package dev.decl.stream;

import com.google.gson.*;
import dev.decl.score.Results;
import java.util.*;

final class MinecraftAccess {
  static Object mc() {
    return Reflect.call(
        Reflect.type("net.minecraft.client.Minecraft"), "func_71410_x,getMinecraft");
  }

  static Object player() {
    return Reflect.field(mc(), "field_71439_g,thePlayer");
  }

  static Object world() {
    return Reflect.field(mc(), "field_71441_e,theWorld");
  }

  static Object screen() {
    return Reflect.field(mc(), "field_71462_r,currentScreen");
  }

  static String prepareForMenu() {
    Object current = screen();
    if (Reflect.is(current, "net.minecraft.client.gui.GuiIngameMenu")) {
      Reflect.call(mc(), "func_147108_a,displayGuiScreen", (Object) null);
      current = screen();
    }
    return current == null ? "" : current.getClass().getSimpleName();
  }

  static Object connection() {
    return Reflect.call(mc(), "func_147114_u,getNetHandler");
  }

  static boolean connected() {
    return player() != null && world() != null && connection() != null;
  }

  static String playerName() {
    return player() == null ? "" : String.valueOf(Reflect.call(player(), "func_70005_c_,getName"));
  }

  static String clean(Object text) {
    return Results.clean(String.valueOf(text));
  }

  static void chat(String text) {
    if (!connected()) throw new IllegalStateException("Minecraft is disconnected");
    if (text.length() > 100 || text.indexOf('\n') >= 0)
      throw new IllegalArgumentException("Invalid chat message");
    Reflect.call(player(), "func_71165_d,sendChatMessage", text);
  }

  static void close() {
    Reflect.call(player(), "func_71053_j,closeScreen");
  }

  static boolean keyDown(int key) {
    return (Boolean) Reflect.call(Reflect.type("org.lwjgl.input.Keyboard"), "isKeyDown", key);
  }

  static boolean chest() {
    return Reflect.is(screen(), "net.minecraft.client.gui.inventory.GuiChest");
  }

  static Object scoreboard() {
    return Reflect.call(world(), "func_96441_U,getScoreboard");
  }

  static Object objective(Object board, int slot) {
    return Reflect.call(board, "func_96539_a,getObjectiveInDisplaySlot", slot);
  }

  static void objective(Object board, int slot, Object objective) {
    Reflect.call(board, "func_96530_a,setObjectiveInDisplaySlot", slot, objective);
  }

  static int colorSlot(Object board) {
    Object team = Reflect.call(board, "func_96509_i,getPlayersTeam", playerName());
    if (team == null) return -1;
    Object color = Reflect.call(team, "func_178775_l,getChatFormat");
    int index = ((Number) Reflect.call(color, "func_175746_b,getColorIndex")).intValue();
    return index < 0 ? -1 : index + 3;
  }

  static final class Board {
    String title = "";
    List<String> lines = new ArrayList<String>(), players = new ArrayList<String>();

    JsonObject json() {
      JsonObject o = new JsonObject();
      o.addProperty("title", clean(title));
      JsonArray a = new JsonArray();
      for (String name : players) {
        JsonObject p = new JsonObject();
        p.addProperty("name", name);
        boolean dead = false;
        for (String line : lines)
          if (clean(line).equals(name) && line.toLowerCase(Locale.ROOT).contains("\u00a7m"))
            dead = true;
        p.addProperty("eliminated", dead);
        a.add(p);
      }
      o.add("players", a);
      return o;
    }
  }

  static Board board() {
    Board result = new Board();
    if (!connected()) return result;
    Object sb = scoreboard();
    int slot = colorSlot(sb);
    Object obj = slot < 0 ? null : objective(sb, slot);
    if (obj == null) obj = objective(sb, 1);
    if (obj == null) return result;
    result.title = String.valueOf(Reflect.call(obj, "func_96678_d,getDisplayName"));
    Collection<?> values = (Collection<?>) Reflect.call(sb, "func_96534_i,getSortedScores", obj);
    List<?> scores = new ArrayList<Object>(values);
    Collections.reverse(scores);
    for (Object score : scores) {
      String name = String.valueOf(Reflect.call(score, "func_96653_e,getPlayerName"));
      if (name.startsWith("#")) continue;
      Object team = Reflect.call(sb, "func_96509_i,getPlayersTeam", name);
      result.lines.add(
          String.valueOf(
              Reflect.call(
                  Reflect.type("net.minecraft.scoreboard.ScorePlayerTeam"),
                  "func_96667_a,formatPlayerName",
                  team,
                  name)));
      if (result.lines.size() == 15) break;
    }
    result.players = Results.sidebar(result.title, result.lines);
    return result;
  }

  static JsonObject menu() {
    JsonObject result = new JsonObject();
    result.addProperty("title", "");
    result.add("slots", new JsonArray());
    if (!chest()) return result;
    Object gui = screen(),
        inv = Reflect.field(gui, "field_147015_w,lowerChestInventory"),
        container = Reflect.field(gui, "field_147002_h,inventorySlots");
    Object display = Reflect.call(inv, "func_145748_c_,getDisplayName");
    result.addProperty("title", clean(Reflect.call(display, "func_150260_c,getUnformattedText")));
    result.addProperty(
        "windowId", ((Number) Reflect.field(container, "field_75152_c,windowId")).intValue());
    int count = ((Number) Reflect.call(inv, "func_70302_i_,getSizeInventory")).intValue();
    List<?> slots = (List<?>) Reflect.field(container, "field_75151_b,inventorySlots");
    JsonArray items = new JsonArray();
    for (int i = 0; i < Math.min(count, slots.size()); i++) {
      Object slot = slots.get(i), stack = Reflect.call(slot, "func_75211_c,getStack");
      if (stack == null) continue;
      JsonObject item = new JsonObject();
      item.addProperty(
          "slot", ((Number) Reflect.field(slot, "field_75222_d,slotNumber")).intValue());
      item.addProperty("label", clean(Reflect.call(stack, "func_82833_r,getDisplayName")));
      items.add(item);
    }
    result.add("slots", items);
    return result;
  }

  static void click(JsonObject snapshot, int slot, int button, boolean shift) {
    JsonObject current = menu();
    if (!current.has("windowId")
        || current.get("windowId").getAsInt() != snapshot.get("windowId").getAsInt()
        || !current.get("title").getAsString().equals(snapshot.get("title").getAsString()))
      throw new IllegalStateException("Menu changed before click");
    boolean exists = false;
    for (JsonElement e : current.getAsJsonArray("slots"))
      if (e.getAsJsonObject().get("slot").getAsInt() == slot) exists = true;
    if (!exists) throw new IllegalStateException("Menu item disappeared");
    Reflect.call(
        Reflect.field(mc(), "field_71442_b,playerController"),
        "func_78753_a,windowClick",
        current.get("windowId").getAsInt(),
        slot,
        button,
        shift ? 1 : 0,
        player());
  }
}
