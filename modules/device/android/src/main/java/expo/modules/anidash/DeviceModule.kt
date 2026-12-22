package expo.modules.anidash

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class DeviceModule : Module() {
  private fun activity() = requireNotNull(appContext.currentActivity)
  private fun checkName(name: String) {
    require(Regex("""(?:eu\.kanade\.(?:tachiyomi|animiru)|org\.aniyomi|aniyomi)\.(?:anime)?extension\.[a-zA-Z0-9_.]+""").matches(name)) { "Unsupported extension package" }
  }
  override fun definition() = ModuleDefinition {
    Name("AniDashDevice")
    Function("privacy") { screen:Boolean, recent:Boolean ->
      val a=activity()
      a.runOnUiThread {
        val flag=android.view.WindowManager.LayoutParams.FLAG_SECURE
        if(screen || (android.os.Build.VERSION.SDK_INT<33 && recent)) a.window.addFlags(flag)
        else a.window.clearFlags(flag)
        if(android.os.Build.VERSION.SDK_INT>=33) a.setRecentsScreenshotEnabled(!recent)
      }
    }
    AsyncFunction("script") { code:String, promise:expo.modules.kotlin.Promise -> ScriptHost(activity(),promise).start(code) }
    AsyncFunction("source") { pkg:String, payload:String ->
      checkName(pkg)
      SourceRuntime.execute(activity().application,pkg,payload)
    }
    Function("brightness") { level: Double ->
      val a = activity()
      a.runOnUiThread {
        val params = a.window.attributes
        params.screenBrightness = if (level < 0) -1f else level.toFloat().coerceIn(0.03f, 1f)
        a.window.attributes = params
      }
    }
    AsyncFunction("install") { uri: String, pkg: String ->
      checkName(pkg)
      val a = activity()
      val pm = a.packageManager
      val file = File(requireNotNull(Uri.parse(uri).path)).canonicalFile
      require(file.parentFile == a.cacheDir.canonicalFile && file.extension == "apk")
      require(file.length() in 1L..67108864L)
      val info = requireNotNull(pm.getPackageArchiveInfo(file.path,PackageManager.GET_META_DATA))
      require(info.packageName == pkg) { "Extension package does not match index" }
      val meta = requireNotNull(info.applicationInfo?.metaData)
      require(meta.containsKey("tachiyomi.animeextension.class") || meta.containsKey("tachiyomi.extension.class")) { "Missing extension metadata" }
      if (android.os.Build.VERSION.SDK_INT >= 26 && !pm.canRequestPackageInstalls()) {
        a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:"+a.packageName)))
        return@AsyncFunction false
      }
      val content = FileProvider.getUriForFile(a,a.packageName+".FileSystemFileProvider",file)
      a.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(content,"application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
      true
    }
    AsyncFunction("remove") { pkg: String ->
      checkName(pkg)
      activity().startActivity(Intent(Intent.ACTION_DELETE, Uri.fromParts("package",pkg,null)))
    }
  }
}
