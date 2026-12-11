import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "dayjs/locale/ru";
import { MantineProvider } from "@mantine/core";
import { DatesProvider } from "@mantine/dates";
import { Route, Routes } from "react-router";

import { MainPage } from "./pages/MainPage";
import { BookingPage } from "./pages/BookingPage";
import { OwnerPage } from "./pages/OwnerPage";

export default function App() {
  return (
    <MantineProvider>
      <DatesProvider settings={{ locale: "ru" }}>
        <Routes>
          <Route path="/" element={<MainPage />} />
          <Route path="/event-types/:id" element={<BookingPage />} />
          <Route path="/owner" element={<OwnerPage />} />
        </Routes>
      </DatesProvider>
    </MantineProvider>
  );
}
