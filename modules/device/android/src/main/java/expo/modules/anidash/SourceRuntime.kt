package expo.modules.anidash
import android.app.Application
import com.aayush262.dartotsu_extension_bridge.aniyomi.*
import eu.kanade.tachiyomi.network.NetworkHelper
import eu.kanade.tachiyomi.extension.util.ExtensionLoader
import eu.kanade.tachiyomi.animesource.model.SAnime
import eu.kanade.tachiyomi.animesource.model.SEpisode
import eu.kanade.tachiyomi.source.model.SChapter
import kotlinx.serialization.json.Json
import kotlinx.coroutines.*
import uy.kohesive.injekt.Injekt
import uy.kohesive.injekt.api.addSingletonFactory
import uy.kohesive.injekt.api.get
import org.json.JSONObject

internal object SourceRuntime {
 private var initialized=false
 @Synchronized fun execute(app:Application, pkg:String, payload:String):List<Map<String,String>> {
  val args=JSONObject(payload)
  val info=app.packageManager.getPackageInfo(pkg,0)
  val version=info.lastUpdateTime.toString()
  if(args.getString("op")=="inspect")return listOf(mapOf("version" to version,"name" to (info.versionName?:"")))
  require(args.getString("version")==version){"Extension changed. Enable again in Settings."}
  if(!initialized){
   Injekt.addSingletonFactory<Application>{ app }
   Injekt.addSingletonFactory { NetworkHelper(app) }
   Injekt.addSingletonFactory { Injekt.get<NetworkHelper>().client }
   Injekt.addSingletonFactory { Json {ignoreUnknownKeys=true;explicitNulls=false} }
   Injekt.addSingletonFactory { AniyomiExtensionManager(app) }
   initialized=true
  }
  ExtensionLoader.selectedPackage=pkg
  val manager=Injekt.get<AniyomiExtensionManager>()
  val manga=args.optBoolean("manga")
  val list=if(manga) manager.fetchInstalledMangaExtensions().orEmpty().flatMap{it.sources.map{s->mapOf("id" to s.id.toString(),"name" to s.name,"lang" to s.lang)}}
    else manager.fetchInstalledAnimeExtensions().orEmpty().flatMap{it.sources.map{s->mapOf("id" to s.id.toString(),"name" to s.name,"lang" to s.lang)}}
  require(list.isNotEmpty()){"No compatible source in this package"}
  if(args.getString("op")=="sources")return list
  val id=args.getString("id")
  require(list.any{it["id"]==id})
  val src:AniyomiSourceMethods=if(manga) MangaSourceMethods(id) else AnimeSourceMethods(id)
  val input=args.getString("input")
  return runBlocking(Dispatchers.IO){withTimeout(40000L){
   when(args.getString("op")){
    "search"->src.getSearchResults(input,1).animes.map{mapOf("name" to it.title,"link" to it.url,"imageUrl" to (it.thumbnail_url?:""))}
    "detail"->{
     val media=SAnime.create().apply{url=input;title=args.optString("title")}
     (if(manga)src.getChapterList(media) else src.getEpisodeList(media)).map{mapOf("name" to it.name,"url" to it.url,"number" to it.episode_number.toString())}
    }
    "pages"->src.getPageList(SChapter.create().apply{url=input;name=args.optString("title")}).map{mapOf("url" to (it.imageUrl?:it.url))}
    "video"->src.getVideoList(SEpisode.create().apply{url=input;name=args.optString("title");episode_number=args.optInt("ep").toFloat()}).map{
       mapOf("url" to it.videoUrl,"quality" to it.videoTitle,"referer" to (it.headers?.get("Referer")?:""),"agent" to (it.headers?.get("User-Agent")?:""))
    }
    else->error("Unknown extension method")
   }
  }}
 }
}
