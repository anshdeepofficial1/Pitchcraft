import { requireNativeModule } from "expo";
export const device = requireNativeModule<{
  source(pkg: string, payload: string): Promise<Record<string, string>[]>;
  script(code: string): Promise<string>;
  install(uri: string, pkg: string): Promise<boolean>;
  remove(pkg: string): Promise<void>;
  privacy(screen: boolean, recent: boolean): void;
  brightness(level: number): void;
}>("AniDashDevice");
