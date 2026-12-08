// Streamer.bot action "GreMi Dock Chat": chat box and moderation menu of the GreMi dock (dock.html).
// Setup (once): Streamer.bot > Actions > right-click > Add, name it exactly  GreMi Dock Chat
//   Sub-Actions > right-click > Core > C# > Execute C# Code, paste this whole file, Compile (should say "Compiled successfully"), Save.
//   TikTok messages go through TikFinity, like the "Join message Tiktok" action: TikFinity > Chatbot > "Allow Streamer.bot to push
//   messages to TikFinity" must be on (https://tikfinity.zerody.one/streamerbot-integration). TikTok can't be moderated from outside.
//   No trigger needed: the dock runs it over the WebSocket server (DoAction).
// Args from the dock:
//   mode      send | timeout | ban
//   platform  all | twitch | youtube | tiktok   (all = Twitch + YouTube + TikTok)
//   message   (send) the text, sent as the broadcaster account
//   user, userId  (timeout/ban) the viewer's name and platform id
//   seconds   (timeout) length; 1 = "kick" (clears their messages, they can chat again right away)
//   reqId     echoed back so the dock can show what happened
// Methods are looked up by name, so a Streamer.bot update that adds or reorders optional parameters doesn't break the compile.
using System;
using System.Linq;
using System.Reflection;
using System.Collections.Generic;

public class CPHInline
{
    public bool Execute()
    {
        string mode = Arg("mode"), platform = Arg("platform"), reqId = Arg("reqId");
        string msg = Arg("message"), user = Arg("user"), userId = Arg("userId"), reason = Arg("reason");
        int secs; if (!int.TryParse(Arg("seconds"), out secs)) secs = 60;
        bool tw = platform == "all" || platform == "twitch", yt = platform == "all" || platform == "youtube", tt = platform == "all" || platform == "tiktok";
        var done = new List<string>(); var failed = new List<string>();

        if (mode == "send" && msg.Length > 0)
        {
            if (tw) (Call("SendMessage", msg, false, true) ? done : failed).Add("Twitch");
            if (yt) (Call("SendYouTubeMessageToLatestMonitored", msg, false, true) || Call("SendYouTubeMessage", msg, false, true) ? done : failed).Add("YouTube");
            if (tt)   // TikFinity's chatbot posts it from the TikTok account logged in there (no answer comes back)
            {
                try { CPH.WebsocketBroadcastJson("{\"action\":\"sendChatbotMessage\",\"args\":{\"message\":\"" + Esc(msg) + "\"}}"); done.Add("TikTok"); }
                catch (Exception e) { CPH.LogWarn("GreMi Dock Chat: TikTok send failed: " + e.Message); failed.Add("TikTok"); }
            }
        }
        else if (mode == "timeout" && user.Length > 0)
        {
            if (platform == "twitch") (Call("TwitchTimeoutUser", user, secs, reason == "" ? "Timed out from the GreMi dock" : reason, false) ? done : failed).Add("Twitch");
            if (platform == "youtube")
            {
                int s = Math.Max(10, secs);   // YouTube's shortest timeout
                bool ok = (userId.Length > 0 && Call("YouTubeTimeoutUserById", userId, s)) || Call("YouTubeTimeoutUserByName", user, s);
                (ok ? done : failed).Add("YouTube");
            }
        }
        else if (mode == "ban" && user.Length > 0)
        {
            if (platform == "twitch") (Call("TwitchBanUser", user, reason == "" ? "Banned from the GreMi dock" : reason, false) ? done : failed).Add("Twitch");
            if (platform == "youtube")
            {
                bool ok = (userId.Length > 0 && Call("YouTubeBanUserById", userId)) || Call("YouTubeBanUserByName", user);
                (ok ? done : failed).Add("YouTube");
            }
        }

        string json = "{\"gdock\":\"result\",\"reqId\":\"" + Esc(reqId) + "\",\"mode\":\"" + Esc(mode) + "\",\"ok\":[" +
            string.Join(",", done.Select(x => "\"" + x + "\"")) + "],\"failed\":[" + string.Join(",", failed.Select(x => "\"" + x + "\"")) + "]}";
        CPH.WebsocketBroadcastJson(json);
        return failed.Count == 0;
    }

    string Arg(string k) { object v; return CPH.TryGetArg(k, out v) && v != null ? v.ToString().Trim() : ""; }
    static string Esc(string s) { return (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", " ").Replace("\n", " "); }

    // Calls CPH.<name>(args...), filling optional (or missing string) parameters with their defaults / null.
    bool Call(string name, params object[] args)
    {
        foreach (MethodInfo m in CPH.GetType().GetMethods().Where(x => x.Name == name).OrderBy(x => x.GetParameters().Length))
        {
            ParameterInfo[] ps = m.GetParameters();
            if (ps.Length < args.Length) continue;
            object[] full = new object[ps.Length]; bool fits = true;
            for (int i = 0; i < ps.Length && fits; i++)
            {
                if (i < args.Length)
                {
                    object a = args[i]; Type t = ps[i].ParameterType;
                    if (a == null || t.IsInstanceOfType(a)) full[i] = a;
                    else { try { full[i] = Convert.ChangeType(a, t); } catch { fits = false; } }
                }
                else if (ps[i].IsOptional) full[i] = ps[i].DefaultValue;
                else if (ps[i].ParameterType == typeof(string)) full[i] = null;   // e.g. broadcastId: the current broadcast
                else fits = false;
            }
            if (!fits) continue;
            try
            {
                object r = m.Invoke(CPH, full);
                CPH.LogInfo("GreMi Dock Chat: " + name + " -> " + (r ?? "done"));
                return r is bool ? (bool)r : true;
            }
            catch (Exception e) { CPH.LogWarn("GreMi Dock Chat: " + name + " failed: " + (e.InnerException ?? e).Message); }
        }
        return false;
    }
}
