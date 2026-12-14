import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "dayjs/locale/ru";
import { AppShell, MantineProvider } from "@mantine/core";
import { DatesProvider } from "@mantine/dates";
import { Route, Routes } from "react-router";

import { MainPage } from "./pages/MainPage";
import { BookingPage } from "./pages/BookingPage";
import { OwnerPage } from "./pages/OwnerPage";
import { cssVariablesResolver, theme } from "./theme";

export default function App() {
  return (
    <MantineProvider theme={theme} cssVariablesResolver={cssVariablesResolver}>
      <DatesProvider settings={{ locale: "ru" }}>
        <AppShell>
          <AppShell.Main>
            <Routes>
              <Route path="/" element={<MainPage />} />
              <Route path="/event-types/:id" element={<BookingPage />} />
              <Route path="/owner" element={<OwnerPage />} />
            </Routes>
          </AppShell.Main>
        </AppShell>
      </DatesProvider>
    </MantineProvider>
  );
}
