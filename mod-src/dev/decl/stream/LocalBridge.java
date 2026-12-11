package dev.decl.stream;

import com.google.gson.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;

/** Only HTTP I/O runs off-thread. It never touches Minecraft objects. */
final class LocalBridge {
    private final Gson gson=new GsonBuilder().setPrettyPrinting().create();
    private final File journal;private final int port;final String clientId;
    final AtomicReference<JsonObject> incoming=new AtomicReference<JsonObject>();
    private final List<JsonObject> outbox=new ArrayList<JsonObject>();private final LinkedHashMap<String,String> receipts=new LinkedHashMap<String,String>();
    private volatile JsonObject snapshot;volatile long lastResponse;volatile String error="Waiting for scoreboard server";
    LocalBridge(File directory)throws IOException{
        if(!directory.isDirectory()&&!directory.mkdirs())throw new IOException("Cannot create config directory");
        File config=new File(directory,"decl-stream-bridge.json");JsonObject settings=config.isFile()?read(config):new JsonObject();
        if(!settings.has("clientId"))settings.addProperty("clientId",UUID.randomUUID().toString());if(!settings.has("port"))settings.addProperty("port",8767);port=settings.get("port").getAsInt();if(port<1024||port>65535)throw new IOException("Invalid bridge port");clientId=settings.get("clientId").getAsString();write(config,settings);
        journal=new File(directory,"decl-stream-journal.json");if(journal.isFile()){JsonObject saved=read(journal);if(saved.has("events"))for(JsonElement e:saved.getAsJsonArray("events"))outbox.add(e.getAsJsonObject());if(saved.has("receipts"))for(Map.Entry<String,JsonElement> e:saved.getAsJsonObject("receipts").entrySet())receipts.put(e.getKey(),e.getValue().getAsString());}
        Thread thread=new Thread(()->loop(),"DECL-local-bridge");thread.setDaemon(true);thread.start();
    }
    private JsonObject read(File file)throws IOException{try(Reader reader=new InputStreamReader(new FileInputStream(file),StandardCharsets.UTF_8)){return new JsonParser().parse(reader).getAsJsonObject();}}
    private void write(File file,JsonObject value)throws IOException{Path tmp=new File(file.getPath()+".tmp").toPath();Files.write(tmp,gson.toJson(value).getBytes(StandardCharsets.UTF_8));try{Files.move(tmp,file.toPath(),StandardCopyOption.REPLACE_EXISTING,StandardCopyOption.ATOMIC_MOVE);}catch(AtomicMoveNotSupportedException e){Files.move(tmp,file.toPath(),StandardCopyOption.REPLACE_EXISTING);}}
    private synchronized void save(){JsonObject root=new JsonObject();root.add("events",gson.toJsonTree(outbox));root.add("receipts",gson.toJsonTree(receipts));try{write(journal,root);}catch(IOException e){throw new IllegalStateException("Cannot save DECL action journal",e);}}
    synchronized void event(JsonObject event){if(outbox.size()>=200)throw new IllegalStateException("DECL event queue is full");outbox.add(event);save();}
    synchronized String receipt(String id){return receipts.get(id);}
    synchronized void receipt(String id,String status){receipts.put(id,status);while(receipts.size()>1000)receipts.remove(receipts.keySet().iterator().next());save();}
    void snapshot(JsonObject value){snapshot=value;}
    private synchronized JsonObject payload(JsonObject base){JsonObject o=new JsonParser().parse(base.toString()).getAsJsonObject();JsonArray events=new JsonArray();for(int i=0;i<Math.min(25,outbox.size());i++)events.add(outbox.get(i));o.add("events",events);return o;}
    private synchronized void acknowledge(JsonObject response){if(!response.has("ack"))return;Set<String> ids=new HashSet<String>();for(JsonElement e:response.getAsJsonArray("ack"))ids.add(e.getAsString());boolean changed=false;for(Iterator<JsonObject> i=outbox.iterator();i.hasNext();)if(ids.contains(MapAutomation.str(i.next(),"id"))){i.remove();changed=true;}if(changed)save();}
    private void loop(){while(true){HttpURLConnection connection=null;try{JsonObject base=snapshot;if(base!=null){byte[] bytes=gson.toJson(payload(base)).getBytes(StandardCharsets.UTF_8);connection=(HttpURLConnection)new URL("http://127.0.0.1:"+port+"/api/bridge").openConnection(Proxy.NO_PROXY);connection.setConnectTimeout(1000);connection.setReadTimeout(1500);connection.setRequestMethod("POST");connection.setRequestProperty("Content-Type","application/json");connection.setDoOutput(true);connection.setFixedLengthStreamingMode(bytes.length);try(OutputStream output=connection.getOutputStream()){output.write(bytes);}if(connection.getResponseCode()!=200)throw new IOException("Bridge returned HTTP "+connection.getResponseCode());JsonObject response;try(Reader reader=new InputStreamReader(connection.getInputStream(),StandardCharsets.UTF_8)){response=new JsonParser().parse(reader).getAsJsonObject();}acknowledge(response);lastResponse=System.currentTimeMillis();incoming.set(response);error="";}}catch(Exception e){error="Scoreboard connection unavailable";}finally{if(connection!=null)connection.disconnect();}try{Thread.sleep(300);}catch(InterruptedException e){return;}}}
}
