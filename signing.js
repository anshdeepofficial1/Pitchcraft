const { withAppBuildGradle } = require("expo/config-plugins");
module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    const sign = `
    def keyPath = System.getenv("ANIDASH_KEY_PROPERTIES")
    def props = new Properties()
    if (keyPath) {
      new File(keyPath).withInputStream { props.load(it) }
    }
    signingConfigs {
        if (keyPath) {
            release {
                storeFile new File(new File(keyPath).parentFile, props.storeFile)
                if (new File(props.storeFile).isAbsolute()) storeFile new File(props.storeFile)
                keyAlias props.keyAlias
                storePassword props.storePassword
                keyPassword props.keyPassword
            }
        }
`;
    const s = c.modResults.contents;
    if (s.includes('def keyPath = System.getenv("ANIDASH_KEY_PROPERTIES")'))
      return c;
    if (
      !s.includes("signingConfigs {") ||
      !/(release\s*\{[^{}]*?)signingConfig signingConfigs.debug/.test(s)
    )
      throw Error("Review generated signing configuration");
    c.modResults.contents = s
      .replace("signingConfigs {", sign)
      .replace(
        /(release\s*\{[^{}]*?)signingConfig signingConfigs.debug/,
        "$1if (keyPath) signingConfig signingConfigs.release",
      )
      .replace(
        /debug\s*\{\s*signingConfig signingConfigs.debug/,
        'debug {\n            applicationIdSuffix ".preview"\n            signingConfig signingConfigs.debug',
      );
    return c;
  });
