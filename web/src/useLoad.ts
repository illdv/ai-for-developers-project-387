import { useEffect, useEffectEvent, useState } from "react";

type Failed = { status: "error" };
type LoadState<S> = { status: "loading" } | Failed | S;

// Загрузка при монтировании и смене key: ответ уходящего key отменяется,
// отказ сети — состояние "error". Результат помнит свой key: при смене
// показываем загрузку, пока не придёт ответ для нового.
export function useLoad<S>(key: string, load: (signal: AbortSignal) => Promise<S | Failed>) {
  const [loaded, setLoaded] = useState<{ key: string; state: S | Failed }>();
  const state: LoadState<S> = loaded?.key === key ? loaded.state : { status: "loading" };
  const run = useEffectEvent(load);

  useEffect(() => {
    const controller = new AbortController();
    run(controller.signal).then(
      (state) => setLoaded({ key, state }),
      () => {
        if (!controller.signal.aborted) setLoaded({ key, state: { status: "error" } });
      },
    );
    return () => controller.abort();
  }, [key]);

  // Замена результата текущего key без перезагрузки — например, перечитанные данные.
  const set = (state: S | Failed) => setLoaded({ key, state });
  return [state, set] as const;
}
