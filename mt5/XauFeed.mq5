//+------------------------------------------------------------------+
//|                                                      XauFeed.mq5 |
//|                             XAU Analytics — Live Price Feeder EA |
//|                                         https://xau.example.com  |
//+------------------------------------------------------------------+
#property copyright   "XAU Analytics"
#property link        "https://xau.example.com"
#property version     "2.00"
#property description "Dedicated Live Price & Candle Feeder EA for MetaTrader 5."
#property description "Streams real-time gold bid/ask and every closed candle (M1 M5 M15 H1 H4 D1) to the XAU Analytics website."
#property description "Zero trading permissions needed. 100% safe for demo, real, or investor accounts."

//--- Inputs
input group "=== Вэб холболтын тохиргоо · Server Configuration ==="
input string ServerUrl            = "https://web-production-4f0081ec.up.railway.app/api/feed/tick"; // Вэбийн хаяг: /api/feed/tick (XauBot-той мөргөлдөхгүй) · Web address
input string AdminToken           = "";                                                             // Админ / Ботын токен · Admin/Bot Token

input group "=== Давтамж ба Оновчлол · Timing & Optimization ==="
input int    ThrottleMs           = 500;  // Илгээх доод завсар (мс) · Min interval between ticks (ms)
input int    HeartbeatSec         = 3;    // Хөдөлгөөнгүй үед шалгах (сек) · Keep-alive heartbeat (s)
input bool   ShowDashboard        = true; // Чарт дээр мэдээлэл харуулах · Show status on chart

input group "=== Лаа · Candles ==="
input bool   SendCandles          = true;  // Хаагдсан лааг сайт руу илгээх · Send closed candles to the site
input string CandlesUrl           = "";    // Хоосон бол ServerUrl-ийн /api/feed/candles · Empty: /api/feed/candles on ServerUrl's site
input int    CandleEverySec       = 15;    // Лаа илгээх завсар (сек) · Candle push interval (s)
input int    CandleChunk          = 5000;  // Нэг хүсэлтэд дээд тал нь хэдэн лаа (≤5000) · Max bars per request (≤5000)
input bool   ServerDstEurope      = true;  // Сервер Европын зуны цаг мөрддөг (түүхийн цагт) · Server follows EU summer time (for history)

//--- Global Variables
ulong    gLastSendTick  = 0;
datetime gLastSendTime  = 0;
ulong    gTicksSent     = 0;
ulong    gErrors        = 0;
int      gLastLatencyMs = 0;
string   gLastStatus    = "ЭХЭЛЖ БАЙНА · INITIALIZING";
double   gLastBid       = 0.0;
double   gLastAsk       = 0.0;
datetime gStartTime     = 0;

//--- Candles: the site's timeframes, the ones signals read first
#define NTF 6
ENUM_TIMEFRAMES gTf[NTF]     = {PERIOD_M15, PERIOD_H1, PERIOD_H4, PERIOD_D1, PERIOD_M5, PERIOD_M1};
string          gTfName[NTF] = {"15min", "1h", "4h", "1day", "5min", "1min"};
string          gTfLabel[NTF]= {"M15", "H1", "H4", "D1", "M5", "M1"};
datetime gCursor[NTF];      // UTC: the next push copies bars from here
datetime gHistFrom[NTF];    // UTC: where this run's history started (for the progress %)
datetime gServerLast[NTF];  // UTC: the newest bar the site has (its answer), 0 = none
datetime gPushedAt[NTF];    // local time of the last push that carried bars of this timeframe
int      gNotReady[NTF];    // CopyRates failures in a row while the terminal loads history
bool     gSynced        = false;  // the site's newest bars are known
bool     gBacklog       = true;   // history still to send: push every second instead of every CandleEverySec
ulong    gLastCandleMs  = 0;
ulong    gLastSyncTryMs = 0;
long     gLastMinute    = 0;
long     gOffset        = 0;      // broker server time minus UTC now, whole hours (seconds)
datetime gOffsetAt      = 0;
string   gCandleStatus  = "ХҮЛЭЭЖ БАЙНА · WAITING";
datetime HISTORY_FROM   = D'2019.01.01 00:00';

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit()
  {
   gStartTime = TimeCurrent();
   gLastSendTick = 0;
   gLastSendTime = 0;
   gTicksSent = 0;
   gErrors = 0;
   gSynced = false;
   gBacklog = true;
   for(int i = 0; i < NTF; i++)
     {
      gCursor[i] = 0; gHistFrom[i] = 0; gServerLast[i] = 0; gPushedAt[i] = 0; gNotReady[i] = 0;
     }
   RefreshOffset();

   // Эхний үнийг уншиж дэлгэцэнд бэлтгэх
   MqlTick tick;
   if(SymbolInfoTick(_Symbol, tick))
     {
      gLastBid = tick.bid;
      gLastAsk = tick.ask;
     }

   // 1 секундын таймер ажиллуулах (Heartbeat болон дэлгэцийн шинэчлэлд)
   EventSetTimer(1);

   PrintFormat("[XauFeed] Асаалаа: %s. Холбогдох хаяг: %s, лаа: %s", _Symbol, ServerUrl, CandleUrl());

   if(StringLen(AdminToken) == 0)
     {
      Print("[XauFeed] АНХААР: AdminToken хоосон байна! Вэб самбараас админ токеноо авч Inputs дээр оруулна уу.");
      gLastStatus = "ТОКЕН БАЙХГҮЙ · MISSING TOKEN";
     }
   else
     {
      gLastStatus = "ХОЛБОГДОЖ БАЙНА · CONNECTING";
     }

   UpdateDashboard();
   return(INIT_SUCCEEDED);
  }

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   EventKillTimer();
   Comment("");
   Print("[XauFeed] Зогслоо. Шалтгаан код: ", reason);
  }

//+------------------------------------------------------------------+
//| Expert tick function                                             |
//+------------------------------------------------------------------+
void OnTick()
  {
   MqlTick tick;
   if(!SymbolInfoTick(_Symbol, tick))
      return;

   // Үнийг дэлгэцэнд нэн даруй шинэчлэх
   gLastBid = tick.bid;
   gLastAsk = tick.ask;

   ulong currentTick = GetTickCount64();

   // Илгээх хугацааны хязгаарлалт (Throttle)
   if(currentTick - gLastSendTick < (ulong)ThrottleMs)
      return;

   SendTickData(tick, false);
  }

//+------------------------------------------------------------------+
//| Timer function (Heartbeat, Candles & Dashboard Refresh)          |
//+------------------------------------------------------------------+
void OnTimer()
  {
   datetime now = TimeCurrent();

   MqlTick tick;
   if(SymbolInfoTick(_Symbol, tick))
     {
      gLastBid = tick.bid;
      gLastAsk = tick.ask;

      // Хэрэв үнэ хэсэг хугацаанд өөрчлөгдөөгүй бол Heartbeat илгээх
      if(now - gLastSendTime >= HeartbeatSec)
        {
         SendTickData(tick, true);
        }
     }

   CandleTimer();
   UpdateDashboard();
  }

//+------------------------------------------------------------------+
//| Escape text for JSON                                             |
//+------------------------------------------------------------------+
string JsonSafe(string s)
  {
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   StringReplace(s, "\r", " ");
   StringReplace(s, "\n", " ");
   return s;
  }

//+------------------------------------------------------------------+
//| Send tick to web server via WebRequest                           |
//+------------------------------------------------------------------+
bool SendTickData(const MqlTick &tick, bool isHeartbeat)
  {
   string cleanToken = AdminToken;
   StringTrimLeft(cleanToken);
   StringTrimRight(cleanToken);

   string cleanUrl = ServerUrl;
   StringTrimLeft(cleanUrl);
   StringTrimRight(cleanUrl);

   if(StringLen(cleanToken) == 0 || StringLen(cleanUrl) == 0)
      return false;

   if(tick.bid <= 0 || tick.ask <= 0)
      return false;

   string serverName = AccountInfoString(ACCOUNT_SERVER);
   double spread = tick.ask - tick.bid;
   string json = "";

   // Хэрэв серверийн хаяг /api/bot/sync бол бүрэн нийцтэй Report бүтцээр илгээнэ
   if(StringFind(cleanUrl, "/api/bot/sync") >= 0)
     {
      string mode = (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_REAL) ? "REAL" : "DEMO";
      long login = AccountInfoInteger(ACCOUNT_LOGIN);
      double balance = AccountInfoDouble(ACCOUNT_BALANCE);
      double equity = AccountInfoDouble(ACCOUNT_EQUITY);
      string currency = AccountInfoString(ACCOUNT_CURRENCY);
      if(StringLen(currency) == 0) currency = "USD";

      json = StringFormat(
         "{\"account\":{\"login\":\"%I64d\",\"mode\":\"%s\",\"balance\":%.2f,\"equity\":%.2f,\"currency\":\"%s\",\"server\":\"%s\"},"
         "\"symbol\":\"%s\",\"bid\":%.3f,\"ask\":%.3f,\"signal\":\"NONE\",\"reason\":\"Live price bridge\","
         "\"runPnl\":0.00,\"positions\":[],\"deals\":[],\"finished\":\"\",\"plannedSeconds\":0,\"elapsedSeconds\":0,\"version\":11,"
         "\"gateOn\":false,\"block\":\"\",\"blockDetail\":\"\",\"tradesToday\":0,\"dayPnl\":0.00,\"dailyLossHit\":false}",
         login, mode, balance, equity, currency, JsonSafe(serverName),
         _Symbol, tick.bid, tick.ask
      );
     }
   else
     {
      // /api/feed/tick болон бусад цэвэр tick хүлээн авагчид
      json = StringFormat(
         "{\"symbol\":\"%s\",\"bid\":%.3f,\"ask\":%.3f,\"spread\":%.3f,\"server\":\"%s\"}",
         _Symbol, tick.bid, tick.ask, spread, JsonSafe(serverName)
      );
     }

   uchar postData[];
   int len = StringToCharArray(json, postData, 0, WHOLE_ARRAY, CP_UTF8);
   if(len <= 1) return false;
   ArrayResize(postData, len - 1); // null terminator-ийг хасах

   string headers = "Content-Type: application/json\r\nX-Bot-Token: " + cleanToken + "\r\n";

   uchar  result[];
   string resultHeaders;
   ulong  startMs = GetTickCount64();

   ResetLastError();
   int res = WebRequest("POST", cleanUrl, headers, 4000, postData, result, resultHeaders);
   ulong latency = GetTickCount64() - startMs;
   gLastLatencyMs = (int)latency;

   if(res == 200)
     {
      gTicksSent++;
      gLastSendTick = GetTickCount64();
      gLastSendTime = TimeCurrent();
      gLastStatus = isHeartbeat ? "ИДЭВХТЭЙ (HEARTBEAT OK)" : "ИДЭВХТЭЙ (LIVE OK)";
      return true;
     }
   else
     {
      gErrors++;
      int err = GetLastError();
      if(err == 4014) // ERR_WEBREQUEST_NOT_ALLOWED
        {
         gLastStatus = "АЛДАА: Tools -> Options -> Allow WebRequest дотор URL нэмнэ үү!";
        }
      else if(res == 401 || res == 403)
        {
         gLastStatus = "АЛДАА: Токен буруу эсвэл админ эрхгүй байна (HTTP 401/403)";
        }
      else if(res == 400)
        {
         gLastStatus = StringFormat("СЕРВЕР АЛДАА: HTTP 400 (Дата формат таарсангүй)", res);
        }
      else if(res > 0)
        {
         gLastStatus = StringFormat("СЕРВЕР АЛДАА: HTTP %d (%d мс)", res, gLastLatencyMs);
        }
      else
        {
         gLastStatus = StringFormat("ХОЛБОЛТЫН АЛДАА: MQL код %d (%s)", err, ServerUrl);
        }
      return false;
     }
  }

//+------------------------------------------------------------------+
//| Candles: broker server time <-> UTC                              |
//+------------------------------------------------------------------+
// Серверийн цаг − UTC, бүтэн цагаар (TimeGMT нь компьютерийн цагаас хамаардаг тул секундээр хэлбэлздэг)
void RefreshOffset()
  {
   long diff = (long)TimeTradeServer() - (long)TimeGMT();
   gOffset = (long)MathRound(diff / 3600.0) * 3600;
   gOffsetAt = TimeLocal();
  }

datetime LastSundayOf(const int year, const int mon)
  {
   MqlDateTime d;
   ZeroMemory(d);
   d.year = year; d.mon = mon; d.day = 31;                       // 3, 10-р сар хоёулаа 31 хоногтой
   datetime t = StructToTime(d);
   MqlDateTime w;
   TimeToStruct(t, w);
   return(t - w.day_of_week * 86400);
  }

// Европын зуны цаг (3-р сарын сүүлийн ням → 10-р сарын сүүлийн ням), серверийн цагаар ойролцоогоор
bool EuSummer(const datetime serverTime)
  {
   MqlDateTime s;
   TimeToStruct(serverTime, s);
   datetime from = LastSundayOf(s.year, 3) + 3 * 3600;
   datetime to   = LastSundayOf(s.year, 10) + 3 * 3600;
   return(serverTime >= from && serverTime < to);
  }

// The offset at a past moment: today's offset, moved by an hour when summer time differs then and now
long OffsetAt(const datetime serverTime)
  {
   if(!ServerDstEurope) return(gOffset);
   long nowDst  = EuSummer(TimeTradeServer()) ? 3600 : 0;
   long thenDst = EuSummer(serverTime) ? 3600 : 0;
   return(gOffset - nowDst + thenDst);
  }

datetime ToUtc(const datetime serverTime) { return((datetime)((long)serverTime - OffsetAt(serverTime))); }
datetime ToServer(const datetime utc)      { return((datetime)((long)utc + OffsetAt((datetime)((long)utc + gOffset)))); }

//+------------------------------------------------------------------+
//| Candles: talking to /api/feed/candles                            |
//+------------------------------------------------------------------+
string CleanToken()
  {
   string t = AdminToken;
   StringTrimLeft(t);
   StringTrimRight(t);
   return(t);
  }

string CandleUrl()
  {
   string u = CandlesUrl;
   StringTrimLeft(u);
   StringTrimRight(u);
   if(StringLen(u) > 0) return(u);
   u = ServerUrl;
   StringTrimLeft(u);
   StringTrimRight(u);
   int p = StringFind(u, "/api/");
   return(p > 0 ? StringSubstr(u, 0, p) + "/api/feed/candles" : u);
  }

// The number after "key": inside the "latest" object; 0 for null or missing
datetime JsonLatest(const string js, const string key)
  {
   int from = StringFind(js, "\"latest\"");
   if(from < 0) return(0);
   int p = StringFind(js, "\"" + key + "\":", from);
   if(p < 0) return(0);
   p += StringLen(key) + 3;
   long v = 0;
   int n = StringLen(js);
   while(p < n)
     {
      ushort ch = StringGetCharacter(js, p);
      if(ch < '0' || ch > '9') break;
      v = v * 10 + (ch - '0');
      p++;
     }
   return((datetime)v);
  }

// One request to the candles endpoint; returns the HTTP code, the answer in `answer`
int CandleRequest(const string method, const string json, string &answer)
  {
   uchar body[];
   if(StringLen(json) > 0)
     {
      int len = StringToCharArray(json, body, 0, WHOLE_ARRAY, CP_UTF8);
      if(len > 1) ArrayResize(body, len - 1);
     }
   string headers = "Content-Type: application/json\r\nX-Bot-Token: " + CleanToken() + "\r\n";
   uchar result[];
   string resultHeaders;
   ResetLastError();
   int res = WebRequest(method, CandleUrl(), headers, 8000, body, result, resultHeaders);
   answer = CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8);
   if(res == 200) return(res);
   int err = GetLastError();
   if(err == 4014)                 gCandleStatus = "АЛДАА: Allow WebRequest-д " + CandleUrl() + " нэмнэ үү · add the URL";
   else if(res == 401 || res == 403) gCandleStatus = "АЛДАА: токен буруу · bad token (HTTP " + (string)res + ")";
   else if(res > 0)                gCandleStatus = StringFormat("СЕРВЕР АЛДАА · server error: HTTP %d %s", res, StringSubstr(answer, 0, 120));
   else                            gCandleStatus = StringFormat("ХОЛБОЛТЫН АЛДАА · connection error: MQL %d", err);
   return(res);
  }

datetime HistoryStart(const int i)
  {
   if(gTf[i] == PERIOD_M1) return(TimeGMT() - 45 * 86400);
   if(gTf[i] == PERIOD_M5) return(TimeGMT() - 180 * 86400);
   return(HISTORY_FROM);
  }

// Learns the site's newest bar per timeframe; each push resumes two bars before it, or sends history
bool SyncLatest()
  {
   string answer;
   if(CandleRequest("GET", "", answer) != 200) return(false);
   for(int i = 0; i < NTF; i++)
     {
      datetime last = JsonLatest(answer, gTfName[i]);
      gServerLast[i] = last;
      datetime start = HistoryStart(i);
      gCursor[i] = last > 0 ? (datetime)MathMax((long)start, (long)last - 2 * PeriodSeconds(gTf[i])) : start;
      gHistFrom[i] = gCursor[i];
      gNotReady[i] = 0;
     }
   gSynced = true;
   gBacklog = true;
   gCandleStatus = "ХОЛБОГДЛОО · SYNCED";
   return(true);
  }

// One push: for each timeframe the closed bars from its cursor, oldest first, CandleChunk bars at most in all
bool PushCandles()
  {
   int budget = (int)MathMax(1, MathMin(CandleChunk, 5000));
   datetime nowServer = TimeTradeServer();
   datetime next[NTF];
   bool more = false;
   string groups = "";
   int total = 0;

   for(int i = 0; i < NTF; i++)
     {
      next[i] = gCursor[i];
      if(budget <= 0) { more = true; continue; }
      ENUM_TIMEFRAMES tf = gTf[i];
      int ps = PeriodSeconds(tf);
      datetime fromS = ToServer(gCursor[i]);
      datetime toS = (datetime)((long)fromS + (long)budget * ps * 2); // a window, so old history is not copied whole
      bool toNow = toS >= nowServer;
      if(toNow) toS = nowServer;

      MqlRates r[];
      ArraySetAsSeries(r, false);
      ResetLastError();
      int got = CopyRates(_Symbol, tf, fromS, toS, r);
      if(got < 0 || (got == 0 && !SeriesInfoInteger(_Symbol, tf, SERIES_SYNCHRONIZED)))
        {
         // the terminal is still loading this history: try again on the next pushes (about 30 s)
         if(++gNotReady[i] <= 30) { more = true; continue; }
         got = 0;
        }
      gNotReady[i] = 0;

      datetime forming = iTime(_Symbol, tf, 0);
      string items = "";
      int cnt = 0, k = 0;
      datetime lastUtc = 0;
      for(k = 0; k < got && cnt < budget; k++)
        {
         // closed bars only: never the one still forming (a 2 s margin on the server clock)
         if(r[k].time >= forming && (long)r[k].time + ps + 2 > (long)nowServer) continue;
         double o = r[k].open, h = r[k].high, l = r[k].low, c = r[k].close;
         if(h < MathMax(o, c) || l > MathMin(o, c) || l < 100 || h > 100000) continue; // the site would refuse the request
         datetime utc = ToUtc(r[k].time);
         items += StringFormat("%s[%I64d,%s,%s,%s,%s]", cnt > 0 ? "," : "", (long)utc,
                               DoubleToString(o, _Digits), DoubleToString(h, _Digits), DoubleToString(l, _Digits), DoubleToString(c, _Digits));
         cnt++;
         lastUtc = utc;
        }
      bool truncated = k < got;
      budget -= cnt;
      total += cnt;
      if(cnt > 0)
         groups += StringFormat("%s{\"tf\":\"%s\",\"items\":[%s]}", StringLen(groups) > 0 ? "," : "", gTfName[i], items);

      if(truncated)    { next[i] = (datetime)((long)lastUtc + ps); more = true; }          // the rest on the next push
      else if(!toNow)  { next[i] = ToUtc(toS); more = true; }                               // nothing more in this window
      else if(cnt > 0) next[i] = (datetime)MathMax((long)gCursor[i], (long)lastUtc - 2 * ps); // caught up: resend the last bars
     }

   string json = StringFormat("{\"symbol\":\"%s\",\"serverOffsetSec\":%I64d,\"bars\":[%s]}", JsonSafe(_Symbol), gOffset, groups);
   string answer;
   if(CandleRequest("POST", json, answer) != 200) return(false);

   for(int i = 0; i < NTF; i++)
     {
      if(next[i] != gCursor[i]) gPushedAt[i] = TimeLocal();
      gCursor[i] = next[i];
      gServerLast[i] = JsonLatest(answer, gTfName[i]);
     }
   gBacklog = more;
   gCandleStatus = more ? StringFormat("ТҮҮХ ИЛГЭЭЖ БАЙНА · SENDING HISTORY (%d лаа · bars)", total) : "ИДЭВХТЭЙ · OK";
   return(true);
  }

// Every second: sync once, then push every CandleEverySec, every minute as a bar closes, and every second while history is behind
void CandleTimer()
  {
   if(!SendCandles || StringLen(CleanToken()) == 0) return;
   if(TimeLocal() - gOffsetAt >= 3600) RefreshOffset();
   ulong ms = GetTickCount64();
   if(!gSynced)
     {
      if(gLastSyncTryMs == 0 || ms - gLastSyncTryMs >= 5000)
        {
         gLastSyncTryMs = ms;
         SyncLatest();
        }
      return;
     }
   long minute = (long)(TimeTradeServer() - 3) / 60;
   bool turned = minute != gLastMinute;
   if(gBacklog || turned || ms - gLastCandleMs >= (ulong)MathMax(1, CandleEverySec) * 1000)
     {
      gLastCandleMs = ms;
      if(PushCandles()) gLastMinute = minute;
     }
  }

// How much of this run's history is sent, in %
int HistoryPct()
  {
   if(!gSynced) return(0);
   if(!gBacklog) return(100);
   double sum = 0;
   datetime now = TimeGMT();
   for(int i = 0; i < NTF; i++)
     {
      double span = (double)(now - gHistFrom[i]);
      sum += span <= 0 ? 1.0 : MathMin(1.0, MathMax(0.0, (double)(gCursor[i] - gHistFrom[i]) / span));
     }
   return((int)MathFloor(sum / NTF * 100));
  }

//+------------------------------------------------------------------+
//| Update chart display                                             |
//+------------------------------------------------------------------+
void UpdateDashboard()
  {
   if(!ShowDashboard)
     {
      Comment("");
      return;
     }

   int uptimeSec = (int)(TimeCurrent() - gStartTime);
   int hours = uptimeSec / 3600;
   int mins = (uptimeSec % 3600) / 60;
   int secs = uptimeSec % 60;
   bool ticksOk = gLastSendTick > 0 && GetTickCount64() - gLastSendTick < 15000;

   string text = "\n";
   text += "=================================================\n";
   text += "   ✦ XAU ANALYTICS — LIVE PRICE & CANDLE FEED ✦   \n";
   text += "=================================================\n";
   text += StringFormat("  Төлөв / Status:    %s\n", gLastStatus);
   text += StringFormat("  Тийк / Ticks:      %s\n", ticksOk ? "OK" : "ХОЦОРСОН · LATE");
   text += StringFormat("  Хэрэгсэл / Symbol: %s | Server: %s\n", _Symbol, AccountInfoString(ACCOUNT_SERVER));
   text += StringFormat("  Үнэ / Price:       Bid: %.2f | Ask: %.2f (Spread: %.2f)\n", gLastBid, gLastAsk, gLastAsk - gLastBid);
   text += StringFormat("  Амжилттай / Sent:  %I64u тийк | Алдаа: %I64u\n", gTicksSent, gErrors);
   text += StringFormat("  Хоцролт / Latency: %d мс\n", gLastLatencyMs);
   text += StringFormat("  Хугацаа / Uptime:  %02d:%02d:%02d\n", hours, mins, secs);
   text += StringFormat("  Вэб хаяг / URL:    %s\n", ServerUrl);
   text += "-------------------------------------------------\n";
   if(!SendCandles)
      text += "  Лаа / Candles:     унтраалттай · off\n";
   else
     {
      text += StringFormat("  Лаа / Candles:     %s\n", gCandleStatus);
      text += StringFormat("  Түүх / History:    %d%% | UTC%+d\n", HistoryPct(), (int)(gOffset / 3600));
      for(int i = 0; i < NTF; i++)
        {
         string last = gServerLast[i] > 0 ? TimeToString(gServerLast[i], TIME_DATE | TIME_MINUTES) + " UTC" : "—";
         string pushed = gPushedAt[i] > 0 ? TimeToString(gPushedAt[i], TIME_SECONDS) : "—";
         text += StringFormat("    %-4s сайтад / on site: %s | илгээсэн / pushed: %s\n", gTfLabel[i], last, pushed);
        }
     }
   text += "=================================================\n";
   text += "  Зөвлөмж: MT5-ийн Tools -> Options -> Expert Advisors\n";
   text += "  хэсэгт Allow WebRequest чагталж сайтын хаягийг оруулна.\n";
   text += "=================================================\n";

   Comment(text);
  }
//+------------------------------------------------------------------+
