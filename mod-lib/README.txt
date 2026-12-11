legacy-results.jar contains only dev.decl.score.Results and Results$Finish,
unchanged from the supplied escape-score-forge-1.8.9-0.2.0-share-score.jar.
These two Java 8 classes parse Dragon Escape's sidebar and result messages.
The original in-game screens, result renderer, lobby and remote relay are not
registered or packaged in the new stream bridge. Teams are set in the local
browser controls; other players do not need to install this bridge.

The new bridge source is in mod-src. BUILD-MOD.ps1 compiles it with JDK 9+
(tested with JDK 21) to Java 8 bytecode using your Forge and Gson JARs.
The distributable includes the compiled mod: rebuilding is optional.
