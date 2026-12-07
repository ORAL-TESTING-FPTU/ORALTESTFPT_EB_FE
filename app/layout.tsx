import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OralBank — Quản lý kho đề",
  description: "Quản lý câu hỏi và cấu trúc đề thi PEN401.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
