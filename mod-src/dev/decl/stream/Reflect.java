package dev.decl.stream;

import java.lang.reflect.*;
import java.util.*;

/** SRG names are used in Forge production; MCP aliases also allow a dev launch. */
final class Reflect {
    private static final Map<String,Field> FIELDS=new HashMap<String,Field>();
    static Object field(Object target,String names) {
        try {
            Class<?> type=target instanceof Class?(Class<?>)target:target.getClass();
            String key=type.getName()+"#"+names;Field f=FIELDS.get(key);
            if(f==null){outer:for(String name:names.split(","))for(Class<?> c=type;c!=null;c=c.getSuperclass())try{f=c.getDeclaredField(name);f.setAccessible(true);FIELDS.put(key,f);break outer;}catch(NoSuchFieldException ignored){} }
            if(f==null)throw new NoSuchFieldException(key);
            return f.get(target instanceof Class?null:target);
        }catch(Exception e){throw new IllegalStateException("Cannot read "+names,e);}
    }
    static Object call(Object target,String names,Object... args) {
        Class<?> type=target instanceof Class?(Class<?>)target:target.getClass();
        try {
            for(String name:names.split(","))for(Class<?> c=type;c!=null;c=c.getSuperclass())for(Method m:c.getDeclaredMethods()) {
                if(!m.getName().equals(name)||m.getParameterTypes().length!=args.length)continue;
                boolean ok=true;Class<?>[] types=m.getParameterTypes();
                for(int i=0;i<args.length;i++)if(args[i]!=null&&!box(types[i]).isInstance(args[i])){ok=false;break;}
                if(ok){m.setAccessible(true);return m.invoke(target instanceof Class?null:target,args);}
            }
            throw new NoSuchMethodException(type.getName()+"."+names);
        }catch(Exception e){throw new IllegalStateException("Cannot call "+names,e);}
    }
    static Class<?> type(String name){try{return Class.forName(name);}catch(Exception e){throw new IllegalStateException(name,e);}}
    private static Class<?> box(Class<?> c){if(c==int.class)return Integer.class;if(c==boolean.class)return Boolean.class;if(c==float.class)return Float.class;if(c==double.class)return Double.class;if(c==long.class)return Long.class;return c;}
    static boolean is(Object object,String type){return object!=null&&Reflect.type(type).isInstance(object);}
}
