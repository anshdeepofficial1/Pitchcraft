import * as Tasks from "expo-task-manager";
import * as Background from "expo-background-task";
import { backgroundSync, read, write } from "./store";
const name = "anidash-tracker-updates";
Tasks.defineTask(name, async () => {
  try {
    if (read("defer", false)) await backgroundSync();
    return Background.BackgroundTaskResult.Success;
  } catch {
    return Background.BackgroundTaskResult.Failed;
  }
});
export async function strategy(defer: boolean) {
  const registered = await Tasks.isTaskRegisteredAsync(name);
  if (defer && !registered)
    await Background.registerTaskAsync(name, { minimumInterval: 15 });
  if (!defer && registered) await Background.unregisterTaskAsync(name);
  write("defer", defer);
  if (!defer) await backgroundSync();
}
