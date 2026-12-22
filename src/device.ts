import { requireNativeModule } from "expo";
export const device = requireNativeModule<{
  install(uri: string, pkg: string): Promise<boolean>;
  remove(pkg: string): Promise<void>;
  brightness(level: number): void;
}>("AniDashDevice");
