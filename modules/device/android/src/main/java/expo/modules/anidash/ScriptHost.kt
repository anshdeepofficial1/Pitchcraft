package expo.modules.anidash

import android.app.Activity
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.WebResourceRequest
import expo.modules.kotlin.Promise
import java.net.InetAddress
import java.util.concurrent.TimeUnit
import okhttp3.*
import org.json.JSONObject
import org.json.JSONTokener

/** One disposable script context. No JavaScript interface, app cookies, filesystem or direct requests. */
internal class ScriptHost(private val activity:Activity,private val promise:Promise){
 private val main=Handler(Looper.getMainLooper())
 private var view:WebView?=null
 private var remaining=32
 private val client=OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
  .callTimeout(12,TimeUnit.SECONDS).dns(object: Dns{
    override fun lookup(hostname:String):List<InetAddress>{
      val addresses=InetAddress.getAllByName(hostname).toList()
      if(addresses.any{it.isAnyLocalAddress || it.isLoopbackAddress || it.isSiteLocalAddress || it.isLinkLocalAddress || it.isMulticastAddress || (it.address.size==16 && (it.address[0].toInt() and 254)==252)})throw java.net.UnknownHostException()
      return addresses
    }
  }).build()
 private fun finish(value:String?,error:String?){
  val w=view?:return
  view=null;main.removeCallbacksAndMessages(null);client.dispatcher.cancelAll()
  w.stopLoading();w.destroy()
  if(error!=null)promise.reject("SOURCE_ERROR",error,null) else promise.resolve(value)
 }
 fun start(code:String){
   main.post {
    try{
     val w=WebView(activity);view=w
     w.settings.apply{javaScriptEnabled=true;allowFileAccess=false;allowContentAccess=false;blockNetworkLoads=true;domStorageEnabled=false}
     w.webViewClient=object:WebViewClient(){
       override fun shouldOverrideUrlLoading(view:WebView?, request:WebResourceRequest?)=true
       override fun onPageFinished(v:WebView?,url:String?){
        if(view==null)return
        w.evaluateJavascript(code){poll()}
       }
     }
     main.postDelayed({finish(null,"Script timed out")},45000)
     w.loadData("<html></html>","text/html","utf-8")
    }catch(e:Exception){if(view==null)promise.reject("SCRIPT_START","WebView unavailable",e)else finish(null,e.message?:"Script error")}
   }
 }
 private fun poll(){
   view?.evaluateJavascript("JSON.stringify(window.finished||window.queue?.shift()||null)") { raw->
    if(view==null)return@evaluateJavascript
    try{
     val text=JSONTokener(raw).nextValue() as? String?:error("Invalid script")
     if(text=="null"){main.postDelayed({poll()},60);return@evaluateJavascript}
     val obj=JSONObject(text)
     when{
      obj.has("error")->finish(null,obj.getString("error").take(180))
      obj.has("done")->finish(obj.getString("done"),null)
      else->{fetch(obj);main.postDelayed({poll()},60)}
     }
    }catch(e:Exception){finish(null,e.message?:"Invalid source response")}
   }
 }
 private fun fetch(msg:JSONObject){
   require(--remaining>=0)
   val id=msg.getInt("id")
   val builder=Request.Builder().url(msg.getString("url"))
   val uri=builder.build().url
   require(uri.isHttps && uri.port==443 && uri.username.isEmpty() && uri.password.isEmpty())
   val headers=msg.optJSONObject("headers")
   headers?.keys()?.forEach{if(it.lowercase() in listOf("user-agent","referer","accept","accept-language","x-requested-with"))builder.header(it,headers.getString(it))}
   fun send(status:Int,body:String){
     main.post{view?.evaluateJavascript("window.deliver("+id+","+status+","+JSONObject.quote(body)+")",null)}
   }
   client.newCall(builder.build()).enqueue(object:Callback{
    override fun onFailure(call:Call,e:java.io.IOException){send(0,"")}
    override fun onResponse(call:Call,response:Response){
     try{response.use{val src=it.body.source();if(src.request(3000001L))send(413,"")else send(it.code,src.readUtf8())}}catch(_:Exception){send(0,"")}
    }
   })
 }
}
