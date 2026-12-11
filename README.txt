DECL STREAM SCOREBOARD + FORGE BRIDGE — 0.3.0

QUICK SETUP
1. Extract this entire ZIP into a folder. Node.js 20+ must be installed.
2. Close Minecraft. Replace the previous escape-score Forge mod with
   escape-score-forge-1.8.9-0.3.0-stream.jar in the mods folder of the
   Forge 1.8.9 profile you actually launch. Do not keep both versions.
   This is a Forge 1.8.9 mod, not a modern Fabric mod.
3. Run START-SCOREBOARD.cmd and keep its window open.
4. Launch Forge 1.8.9, join your Mineplex server, then open:
   http://127.0.0.1:8767/match
5. Open Scoreboard design & totals to set team names, colours and design.
   Apply to OBS. Return to Match control.
6. Enter three or four Minecraft usernames per team. Edit the map pool
   if you want fewer than all 28 maps. Save match setup.
7. Add an OBS Browser Source above your Minecraft capture:
   URL: http://127.0.0.1:8767/overlay
   Width: 1920    Height: 1080
   Keep the default transparent-background CSS in OBS.
8. When the mod shows CONNECTED, click Start new match. This resets points
   to zero, shuffles the pool once, and selects the first map. The host
   starts each round manually. Other players do not need this mod.

WHAT IS AUTOMATIC
- Reads the Dragon Escape sidebar, including crossed-out names, and
  combines it with the original mod's end-of-game result parser.
- Red sidebar row numbers are never treated as tournament points.
- Filters results to your rosters. Four-a-side scores 7,6,5,4,3,2,1,0;
  three-a-side scores 5,4,3,2,1,0. Teammates count too.
- Updates both totals together. The HTML shows each team's +points popup.
- Sends public Minecraft chat, for example:
  [DECL] R1 TEAM CYAN +16 = 16 | TEAM RED +12 = 12
  Long team names are shortened only in chat to fit its length limit.
- Waits eight seconds by default, opens /menu and selects the next map.
  The mod does not press Start.
- Defaults to shuffling once and playing each map once. Options also
  include drawing a random remaining map each round or listed order.
- Stops after the map pool is complete and retains totals/history.

YOUR PREFILLED MENU ROUTE
Game Panel  | Set Game      | left
Set Game    | Legacy Games  | left
Set Game    | Dragon Escape | right
Set Map     | chosen map   | left

All 28 names are prefilled in the order you provided. Selection checks
menu titles and item names rather than coordinates or row numbers.
The Dragon Egg is right-clicked. No confirmation button is configured
because your map menu directly selects the map.

HIDDEN GAME DISPLAY
The old mod's rooms UI, result panel and in-game popups are replaced by
browser controls. This stream version does not use its remote room/draft
relay. Set team rosters in Match control.
Automatic menu navigation is hidden. Unexpected menus remain visible and
are not clicked. You can still open /menu manually.
Minecraft's sidebar is hidden during an active match by default; its data
remains available for scoring. The rest of the HUD remains visible unless
you enable Hide entire Minecraft HUD. That hides HUD elements, not the
world or held item. Pausing restores normal display.
Public score messages still reach other players when your HUD is hidden.

PAUSE, RECOVERY AND CORRECTIONS
Press F8 in Minecraft to stop automation immediately. Escape during menu
selection also stops it. Browser controls have Pause, Resume and Stop.
Minecraft disconnects and scoreboard restarts pause the match. Resume
from the browser when ready.

Automation waits for an unrelated open screen to close. Each expected
menu/item has a ten-second timeout; the full route is capped at 90 seconds.
Failed selection is shown in Match control. Use Retry map selection
between rounds. Status reports 'selection sent', not server-confirmed.

If the result lacks a roster player or sidebar evidence, scores and map
selection wait in Review this round. Enter every player first-to-last
and accept it, or discard the result and replay the same map. Missing
places are never invented. If server messages change so no result is
recognized, pause and correct totals manually; the mod will not guess.

Menu settings and switches can be edited while paused. Roster, map-pool
and order changes require stopping and starting a new match.
Correct exact totals in Scoreboard design & totals for manual adjustments.
History keeps the totals at each accepted result; manual edits do not
rewrite history or send an automatic correction message.

Duplicate events are ignored. Points/history save together. The mod
records claimed actions before sending chat/clicks. If Minecraft crashes
precisely during an action, it avoids automatically repeating it; inspect
chat/the menu and retry if needed.

CUSTOMISE THE OVERLAY
http://127.0.0.1:8767/control
Your slim bar, DECL logo, Minecraftia font, roomier team spacing, purple
centre and larger game/map label are retained. Team-points labels stay
removed. Use the tabs for colours, fonts, position and +points timing.
Apply to OBS publishes design edits; manual points update immediately.
Test +points is preview-only. Import/export design does not change scores.
PREVIEW.html works offline for design only. Automatic game features
require the local server and mod; opening HTML alone is insufficient.

FILES AND CONNECTION
scoreboard-state.json stores design, points, setup and history beside the
server. Keep it when upgrading.
Minecraft creates config/decl-stream-bridge.json for the port/client ID,
and config/decl-stream-journal.json for events and action receipts.
The bridge connects only to 127.0.0.1, port 8767 by default. To change it,
set DECL_PORT for Node and the matching port in the mod's config, then
update the OBS URL.

BUILD AND VERIFICATION
The compiled mod, source and tests are included. The two unchanged
result-parser classes from your original mod are in mod-lib.
Built for Java 8/Forge 1.8.9, using JDK 21. Node tests ran on Node 24.
Verified: 3v3/4v4 points, 28 map defaults, formatted sidebar from your
image, podium merge, duplicate/stale events, incomplete-result review,
persistence, pause/restart/disconnect, right-click route, no Start click,
emergency stop and timeout. A real local Java-to-HTTP-to-Node test saved
12–3 and acknowledged the event journal.
Live Forge loading, Mineplex clicks/chat and OBS rendering still need a
practice-round check. No live public chat or map changes were sent during
development. This package has not been installed into your profile.

Node checks: node tests/tournament.test.cjs
Rebuild JAR: .\BUILD-MOD.ps1 -JavaHome "your JDK directory"
Optional -ForgeJar and -GsonJar arguments override dependency paths.
Rebuild preview: node build-preview.cjs
