package dev.decl.stream;

import com.google.gson.*;
import dev.decl.score.Results;
import java.io.File;
import java.util.*;
import net.minecraftforge.client.event.*;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.fml.common.FMLCommonHandler;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.common.event.FMLInitializationEvent;
import net.minecraftforge.fml.common.eventhandler.*;
import net.minecraftforge.fml.common.gameevent.TickEvent;

@Mod(
    modid = "escape_score",
    name = "DECL Stream Bridge",
    version = "0.4.1",
    clientSideOnly = true,
    acceptedMinecraftVersions = "[1.8.9]",
    acceptableRemoteVersions = "*")
public final class DeclStreamMod {
  private LocalBridge bridge;
  private JsonObject controls = new JsonObject(), mapCommand;
  private Results results;
  private MapAutomation maps;
  private Object connection;
  private String connectionId = UUID.randomUUID().toString(), scope = "", status = "Starting";
  private boolean started, submitted, lastStop;
  private int ticks;
  private long haltedGeneration = -1, lastChat;
  private String haltedMatch = "";
  private MinecraftAccess.Board board = new MinecraftAccess.Board();
  private final Set<String> reported = new HashSet<String>();
  private Object hiddenBoard, normalObjective, colorObjective;
  private int colorSlot = -1;

  @Mod.EventHandler
  public void init(FMLInitializationEvent event) {
    try {
      File game = (File) Reflect.field(MinecraftAccess.mc(), "field_71412_D,mcDataDir");
      bridge = new LocalBridge(new File(game, "config"));
      results =
          new Results(
              now -> sample(now),
              this::startRound,
              map -> {
                if (started && active() && !submitted) {
                  JsonObject loaded = event("mapLoaded");
                  loaded.addProperty("map", map);
                  bridge.event(loaded);
                }
              });
      maps =
          new MapAutomation(
              new MapAutomation.Game() {
                public JsonObject menu() {
                  return MinecraftAccess.menu();
                }

                public String blockingScreen() {
                  return MinecraftAccess.prepareForMenu();
                }

                public boolean escapeDown() {
                  return MinecraftAccess.keyDown(1);
                }

                public void open() {
                  Reflect.call(
                      Reflect.type("net.minecraft.client.settings.KeyBinding"),
                      "func_74506_a,unPressAllKeys");
                  MinecraftAccess.chat("/menu");
                }

                public void click(JsonObject menu, int slot, int button, boolean shift) {
                  MinecraftAccess.click(menu, slot, button, shift);
                }

                public void close() {
                  MinecraftAccess.close();
                }
              },
              (ok, message) -> {
                status = message;
                if (mapCommand != null) {
                  completeCommand(mapCommand, ok, message);
                  mapCommand = null;
                }
              });
      MinecraftForge.EVENT_BUS.register(this);
      if (FMLCommonHandler.instance().bus() != MinecraftForge.EVENT_BUS)
        FMLCommonHandler.instance().bus().register(this);
      status = "Connected to Minecraft; waiting for match control";
    } catch (Exception e) {
      throw new IllegalStateException("DECL Stream Bridge could not initialize", e);
    }
  }

  private static String str(JsonObject object, String key) {
    return MapAutomation.str(object, key);
  }

  private boolean bool(String key) {
    return controls.has(key) && controls.get(key).getAsBoolean();
  }

  private int generation() {
    return controls.has("generation") ? controls.get("generation").getAsInt() : 0;
  }

  private boolean active() {
    return bool("active")
        && !halted()
        && System.currentTimeMillis() - bridge.lastResponse < 5000
        && connectionId.equals(str(controls, "connectionId"));
  }

  private JsonObject event(String type) {
    JsonObject o = new JsonObject();
    o.addProperty("id", UUID.randomUUID().toString());
    o.addProperty("type", type);
    o.addProperty("matchId", str(controls, "matchId"));
    o.addProperty("generation", generation());
    o.addProperty("round", controls.has("round") ? controls.get("round").getAsInt() : 0);
    return o;
  }

  private List<String> roster() {
    List<String> names = new ArrayList<String>();
    if (controls.has("roster"))
      for (JsonElement e : controls.getAsJsonArray("roster")) names.add(e.getAsString());
    return names;
  }

  private void startRound() {
    if (!active() || started || submitted || "review".equals(str(controls, "phase"))) return;
    started = true;
    results.reset();
    if (maps.running()) maps.abort("Round started; menu control stopped");
    bridge.event(event("started"));
    status = "Tracking this round";
  }

  private void sample(long now) {
    board = MinecraftAccess.board();
    if (active()) {
      results.observeRace(board.players, roster(), now);
      results.lobbyCountdown(board.lines);
    }
  }

  private void finish(Results.Finish result) {
    if (result == null || !active() || !started || submitted) return;
    submitted = true;
    JsonObject o = event("finished");
    o.addProperty("map", result.map);
    o.addProperty("hasSidebar", result.hasSidebar);
    o.addProperty("incompletePodium", result.incompletePodium);
    JsonArray order = new JsonArray();
    for (String name : result.forRoster(roster())) order.add(new JsonPrimitive(name));
    o.add("order", order);
    bridge.event(o);
    status = "Round result sent to scoreboard";
  }

  @SubscribeEvent
  public void chat(ClientChatReceivedEvent event) {
    if (bridge == null || !active()) return;
    try {
      Object component = Reflect.field(event, "message");
      String text = String.valueOf(Reflect.call(component, "func_150260_c,getUnformattedText"));
      int type = ((Number) Reflect.field(event, "type")).intValue();
      if (type == 2) {
        results.countdown(text);
        return;
      }
      long now = System.currentTimeMillis();
      for (String line : text.split("\\R")) finish(results.line(line, now));
    } catch (RuntimeException e) {
      halt("Could not read round result: " + e.getMessage());
    }
  }

  private boolean halted() {
    return generation() == haltedGeneration && haltedMatch.equals(str(controls, "matchId"));
  }

  private void halt(String reason) {
    if (bridge == null) return;
    status = reason;
    if (maps != null && maps.running()) maps.abort(reason);
    if (!halted() && !str(controls, "matchId").isEmpty()) {
      bridge.event(event("halt"));
      haltedGeneration = generation();
      haltedMatch = str(controls, "matchId");
    }
  }

  @SubscribeEvent
  public void tick(TickEvent.ClientTickEvent event) {
    if (event.phase != TickEvent.Phase.END || bridge == null) return;
    try {
      restoreSidebar();
      long now = System.currentTimeMillis();
      Object current = MinecraftAccess.connection();
      if (current != connection) {
        connection = current;
        connectionId = UUID.randomUUID().toString();
        results.reset();
        started = submitted = false;
        if (maps.running()) maps.abort("Minecraft connection changed");
      }
      boolean stop = MinecraftAccess.keyDown(66);
      if (stop && !lastStop) halt("Stopped with F8");
      lastStop = stop;
      JsonObject next = bridge.incoming.getAndSet(null);
      if (next != null) {
        String nextScope =
            str(next, "matchId") + "/" + str(next, "generation") + "/" + str(next, "round");
        if (!scope.equals(nextScope)) {
          if (maps.running()) maps.abort("Match control changed");
          controls = next;
          scope = nextScope;
          results.reset();
          started = "racing".equals(str(next, "phase"));
          submitted = false;
        } else controls = next;
      }
      if (bool("active") && now - bridge.lastResponse > 5000 && !halted())
        halt("Scoreboard disconnected; automation paused");
      if (maps.running() && (!active() || "racing".equals(str(controls, "phase"))))
        maps.abort("Match paused, round started, or scoreboard disconnected");
      if (maps.cancelOnEscape()) halt("Stopped with Escape");
      if (active() && MinecraftAccess.connected()) {
        if (++ticks % 5 == 0) sample(now);
        finish(results.timeout(now));
      } else if (++ticks % 5 == 0) board = MinecraftAccess.board();
      if (next != null
          && MinecraftAccess.connected()
          && !halted()
          && now - bridge.lastResponse < 5000
          && next.has("commands"))
        for (JsonElement item : next.getAsJsonArray("commands"))
          command(item.getAsJsonObject(), now);
      maps.tick(now);
      if (ticks % 5 == 0) {
        JsonObject payload = new JsonObject();
        payload.addProperty("clientId", bridge.clientId);
        payload.addProperty("connectionId", connectionId);
        payload.addProperty("connected", MinecraftAccess.connected());
        payload.addProperty("playerName", MinecraftAccess.playerName());
        payload.add("sidebar", board.json());
        payload.add("menu", MinecraftAccess.menu());
        payload.addProperty(
            "automationStatus",
            (maps.running() ? maps.progress() : status)
                + (bridge.error.isEmpty() ? "" : " · " + bridge.error));
        bridge.snapshot(payload);
      }
    } catch (RuntimeException e) {
      try {
        halt("Automation stopped: " + e.getMessage());
      } catch (RuntimeException ignored) {
      }
      System.err.println("[DECL] " + e);
    }
  }

  private void command(JsonObject c, long now) {
    String id = str(c, "id");
    if (!str(c, "matchId").equals(str(controls, "matchId"))
        || c.get("generation").getAsInt() != generation()
        || !str(c, "connectionId").equals(connectionId)
        || now > c.get("expiresAt").getAsLong()) return;
    if (maps.running() && maps.id().equals(id)) return;
    String receipt = bridge.receipt(id);
    if (receipt != null) {
      completeCommand(
          c,
          receipt.equals("ok"),
          receipt.equals("claimed")
              ? "Action was interrupted; inspect Minecraft before retrying"
              : receipt);
      return;
    }
    String type = str(c, "type");
    if (type.equals("chat")) {
      if (now - lastChat < 1500) return;
      String text = str(c, "text");
      if (text.startsWith("/") || !text.startsWith("[DECL] ") || text.length() > 100)
        throw new IllegalArgumentException("Invalid DECL score announcement");
      bridge.receipt(id, "claimed");
      MinecraftAccess.chat(text);
      lastChat = now;
      completeCommand(c, true, "Public score announcement sent");
    } else if (type.equals("map") && active() && !started) {
      if (maps.running()) return;
      bridge.receipt(id, "claimed");
      mapCommand = c;
      maps.begin(c, now);
      status = "Selecting " + str(c, "map");
    }
  }

  private void completeCommand(JsonObject c, boolean ok, String message) {
    String id = str(c, "id");
    if (reported.contains(id)) return;
    bridge.receipt(id, ok ? "ok" : "error: " + message);
    JsonObject o = new JsonObject();
    o.addProperty("id", "ack:" + id);
    o.addProperty("type", "command");
    o.addProperty("matchId", str(c, "matchId"));
    o.addProperty("generation", c.get("generation").getAsInt());
    o.addProperty("commandId", id);
    o.addProperty("ok", ok);
    o.addProperty("message", message);
    bridge.event(o);
    reported.add(id);
  }

  @SubscribeEvent
  public void hideMenu(GuiScreenEvent.DrawScreenEvent.Pre event) {
    if (maps != null && maps.owns(MinecraftAccess.menu())) event.setCanceled(true);
  }

  @SubscribeEvent
  public void mouse(GuiScreenEvent.MouseInputEvent.Pre event) {
    if (maps != null && maps.owns(MinecraftAccess.menu())) event.setCanceled(true);
  }

  @SubscribeEvent
  public void keyboard(GuiScreenEvent.KeyboardInputEvent.Pre event) {
    if (maps != null && maps.owns(MinecraftAccess.menu())) {
      if (maps.cancelOnEscape() || MinecraftAccess.keyDown(66)) halt("Menu selection cancelled");
      event.setCanceled(true);
    }
  }

  @SubscribeEvent(priority = EventPriority.LOWEST)
  public void beforeHud(RenderGameOverlayEvent.Pre event) {
    if (!active()
        || !MinecraftAccess.connected()
        || event.type != RenderGameOverlayEvent.ElementType.ALL) return;
    if (bool("hideHud")) {
      event.setCanceled(true);
      return;
    }
    if (bool("hideSidebar")) {
      restoreSidebar();
      hiddenBoard = MinecraftAccess.scoreboard();
      normalObjective = MinecraftAccess.objective(hiddenBoard, 1);
      colorSlot = MinecraftAccess.colorSlot(hiddenBoard);
      colorObjective = colorSlot < 0 ? null : MinecraftAccess.objective(hiddenBoard, colorSlot);
      MinecraftAccess.objective(hiddenBoard, 1, null);
      if (colorSlot >= 0) MinecraftAccess.objective(hiddenBoard, colorSlot, null);
    }
  }

  @SubscribeEvent
  public void afterHud(RenderGameOverlayEvent.Post event) {
    if (event.type == RenderGameOverlayEvent.ElementType.ALL) restoreSidebar();
  }

  private void restoreSidebar() {
    if (hiddenBoard == null) return;
    MinecraftAccess.objective(hiddenBoard, 1, normalObjective);
    if (colorSlot >= 0) MinecraftAccess.objective(hiddenBoard, colorSlot, colorObjective);
    hiddenBoard = null;
  }
}
