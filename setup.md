# DECL scoreboard setup

Only the host needs the mod. Use the same Windows PC for Minecraft, the scoreboard, and OBS.

## 1. Install and launch

1. Install [Node.js](https://nodejs.org/) 20 or newer and Minecraft Forge **1.8.9**.
2. Extract the entire scoreboard ZIP. Close Minecraft.
3. Copy `escape-score-forge-1.8.9-0.4.1-stream.jar` into your Forge profile's `mods` folder. Remove any older `escape-score` JAR from that folder.
4. Double-click `START-SCOREBOARD.cmd` and leave the window open.
5. Launch Forge 1.8.9 and join the server. Check that [Match control](http://127.0.0.1:8767/match) shows **MOD CONNECTED**.

## 2. Set up OBS

1. Add a **Browser** source above your Minecraft capture.
2. Set the URL to `http://127.0.0.1:8767/overlay`, width to **1920**, and height to **1080**.
3. Open [Scoreboard design & totals](http://127.0.0.1:8767/control), set team names and colors, then click **Apply to OBS**.

## 3. Run a match

1. In [Match control](http://127.0.0.1:8767/match), enter three or four Minecraft usernames per team, one per line.
2. Choose **10**, **12**, or any count from **1 to 28** that fits your map pool. Leave it blank to play the full pool. By default, maps are shuffled once without repeats.
3. Click **Save match setup**, then **Start new match**. This resets both scores to zero.
4. Verify the selected map in Minecraft and **start each round manually**. By default, the mod posts scores in public chat and selects the next map after eight seconds.

The mod resumes the standard pause screen and sends `/menu` directly. It right-clicks the dragon egg and Shift+left-clicks the map. If it waits on a custom screen, close that screen and check **Menu inspector**. Use **Retry map selection** between rounds if needed.

Run a one-map practice match before going live. Check the OBS overlay, points, and chat announcement.

## If something goes wrong

- Press **F8** in Minecraft to pause automation. Click **Resume** in Match control when ready.
- If a result is missing, choose **Enter manual result** and list all roster players from first to last.
- **Replay round** keeps the same map and scores. **Skip round** uses one map slot and awards zero points.
