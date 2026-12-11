package dev.decl.stream;

import com.google.gson.*;
import dev.decl.score.Results;
import java.util.*;

public final class MapAndResultsTest {
  static void check(boolean condition, String message) {
    if (!condition) throw new AssertionError(message);
  }

  static JsonObject menu(String title, String... names) {
    JsonObject m = new JsonObject();
    m.addProperty("title", title);
    m.addProperty("windowId", 1);
    JsonArray slots = new JsonArray();
    for (int i = 0; i < names.length; i++) {
      JsonObject s = new JsonObject();
      s.addProperty("slot", i + 10);
      s.addProperty("label", names[i]);
      slots.add(s);
    }
    m.add("slots", slots);
    return m;
  }

  static JsonObject command() {
    return new JsonParser()
        .parse(
            "{\"id\":\"test\",\"route\":[{\"title\":\"Game Panel\",\"label\":\"Set"
                + " Game\",\"button\":0},{\"title\":\"Set Game\",\"label\":\"Legacy"
                + " Games\",\"button\":0},{\"title\":\"Set Game\",\"label\":\"Dragon"
                + " Escape\",\"button\":1}],\"mapMenuTitle\":\"Set"
                + " Map\",\"map\":\"Sandstorm\",\"nextPageLabel\":\"\",\"confirmTitle\":\"\",\"confirmLabel\":\"\"}")
        .getAsJsonObject();
  }

  static final class Fake implements MapAutomation.Game {
    JsonObject menu = MapAndResultsTest.menu("");
    List<Integer> buttons = new ArrayList<Integer>();
    int count;
    boolean closed, escape;
    String screen = "";
    List<Boolean> shifts = new ArrayList<>();

    public JsonObject menu() {
      return menu;
    }

    public String blockingScreen() {
      return screen;
    }

    public boolean escapeDown() {
      return escape;
    }

    public void open() {
      menu = MapAndResultsTest.menu("Game Panel", "Start Game", "Set Game");
    }

    public void click(JsonObject m, int slot, int button, boolean shift) {
      shifts.add(shift);
      String label = "";
      for (JsonElement e : m.getAsJsonArray("slots"))
        if (e.getAsJsonObject().get("slot").getAsInt() == slot)
          label = e.getAsJsonObject().get("label").getAsString();
      check(!label.equals("Start Game"), "Never start the game");
      buttons.add(button);
      count++;
      if (count == 1) menu = MapAndResultsTest.menu("Set Game", "Legacy Games");
      if (count == 2) menu = MapAndResultsTest.menu("Set Game", "Dragon Escape");
      if (count == 3) menu = MapAndResultsTest.menu("Set Map", "Frost Run", "Sandstorm");
    }

    public void close() {
      closed = true;
      menu = MapAndResultsTest.menu("");
    }
  }

  public static void main(String[] args) {
    List<String> players =
        Arrays.asList("CraftainJulius", "__Monster", "Slowbake", "Bluwu", "Coolhairguy", "Mapibri");
    List<String> raw =
        Arrays.asList(
            "",
            "\u00a7ePlayers",
            "\u00a7eCraftainJulius",
            "\u00a7e__Monster",
            "\u00a7eSlowbake",
            "\u00a7a\u00a7mBluwu",
            "\u00a77\u00a7mCoolhairguy",
            "\u00a77\u00a7mMapibri",
            "",
            "mineplex.com svg8e6ff");
    check(
        Results.sidebar("\u00a76DRAGON ESCAPE", raw).equals(players),
        "Screenshot sidebar order including crossed-out players");
    check(Results.sidebar("Other Game", raw).isEmpty(), "Ignore unrelated game");
    List<String> loaded = new ArrayList<>();
    Results startParser = new Results(now -> {}, () -> {}, loaded::add);
    startParser.line("Game - Dragon Escape", 100);
    startParser.line("Douglas the Dragon is after you!", 101);
    startParser.line("Map - Frost Run created by Test", 102);
    check(loaded.equals(Collections.singletonList("Frost Run")), "Parse actual map on start");
    Results parser = new Results();
    parser.observeRace(players, players, 10000);
    parser.line("Game - Dragon Escape", 10010);
    parser.line("1st Place - CraftainJulius", 10011);
    parser.line("2nd Place - __Monster", 10012);
    parser.line("3rd Place - Slowbake", 10013);
    Results.Finish finish = parser.line("Map - Into the Jungle created by Test", 10014);
    check(finish != null && finish.hasSidebar, "Combine podium and captured sidebar");
    check(finish.forRoster(players).equals(players), "Every player ordered");
    check(finish.map.equals("Into the Jungle"), "Strip map credit");
    check(
        finish.forRoster(players.subList(1, 6)).equals(players.subList(1, 6)),
        "Ignore non-roster players");
    check(parser.timeout(15000) == null, "Do not finish twice");
    parser.reset();
    parser.observeRace(players, players, 20000);
    parser.line("Game - Dragon Escape", 20001);
    parser.line("1st Place - CraftainJulius", 20002);
    check(parser.timeout(22000).incompletePodium, "Result timeout without map line");
    Fake game = new Fake();
    final boolean[] ok = {false};
    MapAutomation runner = new MapAutomation(game, (success, msg) -> ok[0] = success);
    runner.begin(command(), 0);
    for (int i = 0; i < 7; i++) runner.tick(i * 1000);
    check(ok[0], "Map selection completes");
    check(game.buttons.equals(Arrays.asList(0, 0, 1, 0)), "Left, left, RIGHT on egg, left on map");
    check(
        game.shifts.equals(Arrays.asList(false, false, false, true)),
        "Shift only the final map click");
    check(game.closed, "Close owned menu");
    check(game.count == 4, "Exactly four clicks; no start click");
    game = new Fake();
    game.screen = "GuiChat";
    runner = new MapAutomation(game, (success, msg) -> check(!success, "Fresh Escape must stop"));
    runner.begin(command(), 0);
    runner.tick(12000);
    check(
        runner.running()
            && runner.progress().contains("GuiChat")
            && game.menu.get("title").getAsString().isEmpty(),
        "Wait for an unrelated screen");
    game.escape = true;
    game.screen = "";
    runner.tick(12100);
    runner.tick(12200);
    check(runner.running() && runner.owns(game.menu), "Escape used to resume must not abort /menu");
    game.escape = false;
    runner.tick(12300);
    game.escape = true;
    runner.tick(12400);
    check(!runner.running() && game.closed && game.count == 0, "Fresh Escape still cancels");
    game = new Fake();
    runner = new MapAutomation(game, (success, msg) -> check(!success, "Abort must fail"));
    runner.begin(command(), 0);
    runner.tick(0);
    runner.abort("Emergency stop");
    runner.tick(1000);
    check(game.count == 0 && game.closed, "Emergency stop prevents all further clicks");
    game = new Fake();
    runner = new MapAutomation(game, (success, msg) -> check(!success, "Timeout must fail"));
    runner.begin(command(), 0);
    runner.tick(0);
    game.menu = MapAndResultsTest.menu("Unexpected", "Set Game");
    runner.tick(1000);
    runner.tick(11000);
    check(!runner.running() && game.count == 0, "Wrong menu gets no clicks");
    check(
        MapAutomation.find(menu("Set Map", "Sandstorm", "Sandstorm"), "Sandstorm") == -2,
        "Ambiguous names rejected");
    System.out.println(
        "PASS: captured screenshot sidebar, crossed-out players, podium merge,"
            + " timeout/deduplication, exact menu sequence, right-click, Shift+left-click, Escape"
            + " resume, no start, abort and unexpected-menu timeout.");
  }
}
