"""Adapt only the Kotlin source layer of the pinned AniDash Flutter bridge."""
import pathlib, shutil, sys
root=pathlib.Path(__file__).resolve().parent
source=pathlib.Path(sys.argv[1])/'packages/dartotsu_extension_bridge/android'
out=root/'modules/device/android/buildInput'
if out.exists(): shutil.rmtree(out)
shutil.copytree(source/'src/main/kotlin',out,ignore=shutil.ignore_patterns("AniyomiBridge.kt","DartotsuExtensionBridgePlugin.kt","installer"))
base=out/'eu/kanade/tachiyomi'
p=base/'network/OkHttpExtensions.kt'
p.write_text(p.read_text().replace('context(Json)','context(json: Json)').replace('        decodeFromBufferedSource(deserializer, it)','        json.decodeFromBufferedSource(deserializer, it)'))
p=base/'extension/util/ExtensionLoader.kt'
s=p.read_text().replace('object ExtensionLoader {','object ExtensionLoader {\n    @Volatile var selectedPackage: String? = null')
s=s.replace('filter { isPackageAnExtension(', 'filter { it.packageName == selectedPackage && isPackageAnExtension(')
assert 'var selectedPackage:' in s and s.count('== selectedPackage')==2
p.write_text(s)

p=base/'network/NetworkHelper.kt'
s=p.read_text()
p.write_text(s[:s.index('        val trustAllCerts')]+'        val builder = OkHttpClient.Builder()\n'+s[s.index('            .cookieJar(cookieJar)'):])
