import { useOutletContext } from "react-router-dom";
import type { AppShellContext as AppShellContextValue } from "../types";

export function useAppShellContext() {
  return useOutletContext<AppShellContextValue>();
}
