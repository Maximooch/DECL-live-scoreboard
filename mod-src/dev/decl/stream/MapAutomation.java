package dev.decl.stream;

import com.google.gson.*;
import java.util.*;
import java.util.function.BiConsumer;

/** Runs on the client tick thread. Item labels and menu titles must both match. */
final class MapAutomation {
  interface Game {
    JsonObject menu();

    String blockingScreen();

    boolean escapeDown();

    void open();

    void click(JsonObject menu, int slot, int button, boolean shift);

    void close();
  }

  private final Game game;
  private final BiConsumer<Boolean, String> finished;
  private JsonObject command;
  private int step, stage, pages;
  private long since, ready, total;
  private String lastFrame = "";
  private boolean opened, escapeArmed;
  private String progress;

  String progress() {
    return progress;
  }

  // Escape may still be held from dismissing a screen before /menu.
  boolean cancelOnEscape() {
    return running() && opened && escapeArmed && game.escapeDown();
  }

  MapAutomation(Game game, BiConsumer<Boolean, String> finished) {
    this.game = game;
    this.finished = finished;
  }

  boolean running() {
    return command != null;
  }

  String id() {
    return command == null ? "" : str(command, "id");
  }

  void begin(JsonObject value, long now) {
    if (running()) throw new IllegalStateException("A map selection is already running");
    command = value;
    step = stage = pages = 0;
    since = ready = total = now;
    lastFrame = "";
    opened = escapeArmed = false;
    progress = "Preparing /menu";
  }

  boolean owns(JsonObject menu) {
    if (!running() || !opened) return false;
    String title = str(menu, "title");
    if (title.equalsIgnoreCase(str(command, "mapMenuTitle"))
        || (!str(command, "confirmTitle").isEmpty()
            && title.equalsIgnoreCase(str(command, "confirmTitle")))) return true;
    for (JsonElement e : command.getAsJsonArray("route"))
      if (title.equalsIgnoreCase(str(e.getAsJsonObject(), "title"))) return true;
    return false;
  }

  void abort(String reason) {
    if (!running()) return;
    finish(false, reason);
  }

  private void finish(boolean ok, String text) {
    try {
      if (owns(game.menu())) game.close();
    } catch (RuntimeException ignored) {
    }
    command = null;
    finished.accept(ok, text);
  }

  void tick(long now) {
    if (!running()) return;
    try {
      if (cancelOnEscape()) {
        abort("Stopped with Escape");
        return;
      }
      if (opened && !game.escapeDown()) escapeArmed = true;
      if (now - total > 90000 || (opened && now - since > 10000)) {
        finish(false, "Timed out: " + progress);
        return;
      }
      if (now < ready) return;
      if (stage == 0) {
        String screen = game.blockingScreen();
        if (!screen.isEmpty()) {
          progress = "Close " + screen + " to continue /menu";
          return;
        }
        progress = "Waiting for /menu to open";
        escapeArmed = !game.escapeDown();
        game.open();
        opened = true;
        stage = 1;
        since = now;
        ready = now + 500;
        return;
      }
      JsonObject menu = game.menu();
      String frame = menu.toString(), title = str(menu, "title");
      if (stage == 4) {
        if (!title.isEmpty() && !owns(menu)) {
          finish(false, "Unexpected confirmation menu: " + title);
          return;
        }
        finish(true, "Map selection sent; waiting for the host");
        return;
      }

      JsonArray route = command.getAsJsonArray("route");
      String expected, label;
      int button = 0;
      if (stage == 1 && step < route.size()) {
        JsonObject s = route.get(step).getAsJsonObject();
        expected = str(s, "title");
        label = str(s, "label");
        button = s.has("button") ? s.get("button").getAsInt() : 0;
      } else if (stage == 3) {
        expected = str(command, "confirmTitle");
        label = str(command, "confirmLabel");
      } else {
        stage = 2;
        expected = str(command, "mapMenuTitle");
        label = str(command, "map");
      }
      progress =
          "Waiting for "
              + expected
              + " > "
              + label
              + " (current: "
              + (title.isEmpty() ? "no menu" : title)
              + ")";
      if (title.isEmpty() || frame.equals(lastFrame) || !title.equalsIgnoreCase(expected)) return;
      int slot = find(menu, label);
      if (slot == -2) {
        finish(false, "More than one item is named " + label);
        return;
      }
      if (slot < 0) {
        if (stage == 2 && !str(command, "nextPageLabel").isEmpty()) {
          int next = find(menu, str(command, "nextPageLabel"));
          if (next >= 0) {
            if (++pages > 12) {
              finish(false, "Map was not found in 12 pages");
              return;
            }
            game.click(menu, next, 0, false);
            lastFrame = frame;
            ready = now + 600;
            since = now;
            return;
          }
        }
        return;
      }
      if (label.toLowerCase(Locale.ROOT).matches(".*\\b(start|begin|launch)\\b.*") && stage != 2) {
        finish(false, "Refusing a game-start button");
        return;
      }
      game.click(menu, slot, button, stage == 2);
      lastFrame = frame;
      ready = now + 700;
      since = now;
      if (stage == 1) {
        step++;
        if (step >= route.size()) stage = 2;
      } else if (stage == 2) {
        stage = str(command, "confirmLabel").isEmpty() ? 4 : 3;
      } else if (stage == 3) stage = 4;
    } catch (RuntimeException e) {
      finish(false, e.getMessage() == null ? "Menu action failed" : e.getMessage());
    }
  }

  static int find(JsonObject menu, String name) {
    int found = -1;
    if (!menu.has("slots")) return found;
    for (JsonElement e : menu.getAsJsonArray("slots")) {
      JsonObject item = e.getAsJsonObject();
      if (str(item, "label").equalsIgnoreCase(name)) {
        if (found >= 0) return -2;
        found = item.get("slot").getAsInt();
      }
    }
    return found;
  }

  static String str(JsonObject o, String key) {
    return o.has(key) && !o.get(key).isJsonNull() ? o.get(key).getAsString() : "";
  }
}
