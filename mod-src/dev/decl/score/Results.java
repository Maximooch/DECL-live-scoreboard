/*
 * Recovered from the supplied legacy-results.jar with CFR 0.152 and adapted for DECL.
 */
package dev.decl.score;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.TreeMap;
import java.util.function.Consumer;
import java.util.function.LongConsumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class Results {
  private static final Pattern NAME = Pattern.compile("[A-Za-z0-9_]{1,16}");
  private static final Pattern FORMATTING = Pattern.compile("(?i)\u00a7[0-9a-fk-orx]");
  private static final Pattern HEADER =
      Pattern.compile("(?i)^Game\\s*[-\u2013\u2014]\\s*Dragon Escape$");
  private static final Pattern PLACE =
      Pattern.compile("(?i)^(1st|2nd|3rd)\\s+Place\\s*[-:\u00bb]?\\s+([A-Za-z0-9_]{1,16})$");
  private static final Pattern MAP =
      Pattern.compile("(?i)^Map\\s*[-\u2013\u2014]\\s*(.+?)(?:\\s+created by\\s+.*)?$");
  private List<String> board = Collections.emptyList();
  private List<String> fullBoard = Collections.emptyList();
  private long boardTime;
  private long fullTime;
  private long headerTime;
  private final TreeMap<Integer, String> podium = new TreeMap<>();
  private boolean collecting;
  private boolean completed;
  private final LongConsumer readSidebar;
  private final Runnable startingGame;
  private static final Pattern COUNTDOWN =
      Pattern.compile(
          "(?i)^(?:(?:Game|Lobby|Countdown|Start)>\\s*)?(?:(?:the |your"
              + " )?(?:game|round|match)\\s+(?:is\\s+)?(?:starts?|starting|begins?|will"
              + " start)|starting|teleporting to (?:the"
              + " )?game)\\s+in\\s+([0-9]{1,3})(?:\\.0+)?(?:\\s*(?:s|seconds?))?[.!]*$");

  public Results() {
    this(now -> {});
  }

  public Results(LongConsumer sampleSidebar) {
    this(sampleSidebar, () -> {});
  }

  public Results(LongConsumer sampleSidebar, Runnable onStart) {
    this(sampleSidebar, onStart, map -> {});
  }

  private final Consumer<String> mapLoaded;

  public Results(LongConsumer sampleSidebar, Runnable onStart, Consumer<String> mapLoaded) {
    this.mapLoaded = mapLoaded;
    this.readSidebar = sampleSidebar;
    this.startingGame = onStart;
  }

  public void countdown(String value) {
    this.checkCountdown(Results.clean(value));
  }

  private void checkCountdown(String value) {
    Matcher matcher = COUNTDOWN.matcher(value);
    if (matcher.matches() && Integer.parseInt(matcher.group(1)) <= 5) {
      this.startingGame.run();
    }
  }

  public void lobbyCountdown(List<String> lines) {
    String value = "";
    for (String text : lines) {
      String lineText = Results.clean(text);
      this.checkCountdown(lineText);
      if (value.toLowerCase(Locale.ROOT).endsWith(" in")) {
        this.checkCountdown(value + " " + lineText);
      }
      value = lineText;
    }
  }

  public static String clean(String value) {
    return FORMATTING
        .matcher(value)
        .replaceAll("")
        .replace('\u00a0', ' ')
        .replace("\u200b", "")
        .trim();
  }

  public static boolean validName(String value) {
    return value != null && NAME.matcher(value).matches();
  }

  public static String key(String value) {
    return value.toLowerCase(Locale.ROOT);
  }

  public static List<String> sidebar(String value, List<String> lines) {
    ArrayList<String> players = new ArrayList<String>();
    if (!Results.clean(value).equalsIgnoreCase("Dragon Escape")) {
      return players;
    }
    boolean foundPlayers = false;
    HashSet<String> seen = new HashSet<String>();
    for (String text : lines) {
      String lineText = Results.clean(text);
      if (!foundPlayers) {
        foundPlayers = lineText.equalsIgnoreCase("Players");
        continue;
      }
      if (lineText.isEmpty() && players.isEmpty()) continue;
      if (!Results.validName(lineText)) break;
      if (!seen.add(Results.key(lineText))) continue;
      players.add(lineText);
    }
    return players;
  }

  public void observe(List<String> lines, long now) {
    if (!lines.isEmpty() && !this.completed) {
      this.board = new ArrayList<String>(lines);
      this.boardTime = now;
    }
  }

  public void observeRace(List<String> lines, List<String> rosterNames, long now) {
    this.observe(lines, now);
    if (this.completed
        || rosterNames.isEmpty()
        || this.board.isEmpty()
        || this.board.size() + this.podium.size() < rosterNames.size()) {
      return;
    }
    HashSet<String> seen = new HashSet<String>();
    for (String value : this.board) {
      seen.add(Results.key(value));
    }
    for (String value : this.podium.values()) {
      seen.add(Results.key(value));
    }
    for (String value : rosterNames) {
      if (seen.contains(Results.key(value))) continue;
      return;
    }
    this.fullBoard = this.board;
    this.fullTime = this.boardTime;
  }

  public void reset() {
    this.board = Collections.emptyList();
    this.fullBoard = Collections.emptyList();
    this.podium.clear();
    this.completed = false;
    this.collecting = false;
    this.fullTime = 0L;
    this.boardTime = 0L;
  }

  public Finish line(String value, long now) {
    Matcher matcher;
    String text = Results.clean(value);
    this.checkCountdown(text);
    if (HEADER.matcher(text).matches()) {
      this.collecting = true;
      this.headerTime = now;
      this.podium.clear();
      if (!this.completed) {
        this.readSidebar.accept(now);
      }
      return null;
    }
    if (!this.collecting || now - this.headerTime > 5000L) {
      return null;
    }
    if (this.podium.isEmpty() && text.equalsIgnoreCase("Douglas the Dragon is after you!")) {
      this.startingGame.run();
      this.collecting = true;
    }
    if ((matcher = PLACE.matcher(text)).matches()) {
      this.podium.put(matcher.group(1).charAt(0) - 48, matcher.group(2));
      if (!this.completed) {
        this.readSidebar.accept(now);
      }
      return null;
    }
    Matcher matcher2 = MAP.matcher(text);
    if (!matcher2.matches()) {
      return null;
    }
    this.collecting = false;
    if (this.podium.isEmpty()) {
      this.startingGame.run();
      this.mapLoaded.accept(matcher2.group(1));
      return null;
    }
    return this.finish(matcher2.group(1), now);
  }

  public Finish timeout(long now) {
    if (!this.collecting || now - this.headerTime < 1800L) {
      return null;
    }
    this.collecting = false;
    return this.finish("", now);
  }

  private Finish finish(String value, long now) {
    if (this.completed || !this.podium.containsKey(1)) {
      return null;
    }
    this.readSidebar.accept(now);
    this.completed = true;
    ArrayList<String> players = new ArrayList<String>();
    HashSet<String> seen = new HashSet<String>();
    for (String winner : this.podium.values()) {
      if (!seen.add(Results.key(winner))) continue;
      players.add(winner);
    }
    boolean incompletePodium = podium.size() != 3 || seen.size() != 3;
    List<String> lines =
        !this.fullBoard.isEmpty() && now - this.fullTime <= 15000L
            ? this.fullBoard
            : (now - this.boardTime <= 15000L ? this.board : Collections.emptyList());
    for (String text : lines) {
      if (!seen.add(Results.key(text))) continue;
      players.add(text);
    }
    return new Finish(value, players, !lines.isEmpty(), incompletePodium);
  }

  public static final class Finish {
    public final String map;
    public final List<String> order;
    public final boolean hasSidebar, incompletePodium;

    public Finish(String value, List<String> lines, boolean hasSidebar, boolean incompletePodium) {
      this.incompletePodium = incompletePodium;
      this.map = value;
      this.order = Collections.unmodifiableList(new ArrayList<String>(lines));
      this.hasSidebar = hasSidebar;
    }

    public List<String> forRoster(List<String> lines) {
      HashMap<String, String> roster = new HashMap<String, String>();
      for (String object : lines) {
        roster.put(Results.key(object), object);
      }
      ArrayList<String> players = new ArrayList<>();
      for (String value : this.order) {
        String text = roster.remove(Results.key(value));
        if (text == null) continue;
        players.add(text);
      }
      return players;
    }
  }
}
