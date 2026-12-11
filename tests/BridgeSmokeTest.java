package dev.decl.stream;
import com.google.gson.*;
import java.io.*;

/** Exercised against a real local Node HTTP server, with no Minecraft chat sent. */
public final class BridgeSmokeTest {
    public static void main(String[] args)throws Exception{
        LocalBridge bridge=new LocalBridge(new File(args[0]));JsonObject snapshot=new JsonObject();snapshot.addProperty("clientId",bridge.clientId);snapshot.addProperty("connectionId","test-connection");snapshot.addProperty("connected",true);snapshot.addProperty("playerName","TestHost");snapshot.add("sidebar",new JsonObject());snapshot.add("menu",new JsonObject());bridge.snapshot(snapshot);
        long deadline=System.currentTimeMillis()+15000;boolean sent=false;
        while(System.currentTimeMillis()<deadline){JsonObject c=bridge.incoming.getAndSet(null);if(c!=null&&c.has("active")&&c.get("active").getAsBoolean()&&!sent){
            JsonObject start=new JsonObject();start.addProperty("id","http-start");start.addProperty("type","started");start.addProperty("matchId",c.get("matchId").getAsString());start.addProperty("generation",c.get("generation").getAsInt());start.addProperty("round",1);bridge.event(start);
            JsonObject end=new JsonParser().parse(start.toString()).getAsJsonObject();end.addProperty("id","http-finish");end.addProperty("type","finished");end.addProperty("hasSidebar",true);end.addProperty("map","Into the Jungle");end.add("order",c.getAsJsonArray("roster"));bridge.event(end);sent=true;
        }if(sent&&c!=null&&c.has("phase")&&c.get("phase").getAsString().equals("complete")){System.out.println("PASS: Java HTTP bridge round trip and durable event acknowledgement");return;}Thread.sleep(50);}
        throw new AssertionError("Bridge round trip timed out: "+bridge.error);
    }
}
