// src/app/layout.tsx
"use client"; // Mark as client component to ensure Chakra UI works correctly

import { Inter, Montserrat } from "next/font/google";
import {
  ChakraProvider,
  ColorModeScript,
  Box,
  extendTheme,
  createLocalStorageManager,
} from "@chakra-ui/react";
import "./globals.css";
import "react-toastify/dist/ReactToastify.css";
import { ToastContainer } from "react-toastify";
import ErrorBoundary from "@/components/ErrorBoundary";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

// Create a color mode manager to fix hydration mismatch
const colorModeManager = createLocalStorageManager("kb-dojo-color-mode");

// Refined theme configuration
const config = {
  initialColorMode: "light", // Start with light mode for consistency
  useSystemColorMode: false, // Disable system color mode to prevent hydration mismatches
};

// Extend the theme with custom styles or components if needed
const theme = extendTheme({
  config,
  fonts: {
    heading: "var(--font-montserrat), sans-serif",
    body: "var(--font-inter), system-ui, sans-serif",
  },
  colors: {
    brand: {
      50: "#e6f7ff",
      100: "#b3e0ff",
      200: "#80caff",
      300: "#4db3ff",
      400: "#1a9dff",
      500: "#0087e6",
      600: "#0069b3",
      700: "#004c80",
      800: "#002e4d",
      900: "#00111a",
    },
    ambient: {
      primary: "#6366f1",
      secondary: "#8b5cf6",
      accent: "#a78bfa",
      background: "rgba(15, 23, 42, 0.65)",
      card: "rgba(30, 41, 59, 0.75)",
      text: "#f8fafc",
    },
  },
  styles: {
    global: (props: { colorMode: string }) => ({
      body: {
        bg: props.colorMode === "dark" ? "gray.900" : "gray.50", // Darker background for better contrast
        color: props.colorMode === "dark" ? "whiteAlpha.900" : "gray.800",
        transitionProperty: "all",
        transitionDuration: "normal",
        lineHeight: "base",
      },
      // Style links globally
      a: {
        color: props.colorMode === "dark" ? "brand.300" : "brand.500",
        _hover: {
          textDecoration: "underline",
        },
      },
    }),
  },
  components: {
    Button: {
      baseStyle: {
        fontWeight: "500",
        borderRadius: "md",
        _focus: {
          boxShadow: "none",
          outline: "2px solid",
          outlineColor: "brand.300",
          outlineOffset: "1px",
        },
      },
      variants: {
        glass: (props: { colorMode: string }) => ({
          bg:
            props.colorMode === "dark"
              ? "rgba(45, 55, 72, 0.5)"
              : "rgba(255, 255, 255, 0.7)",
          backdropFilter: "blur(8px)",
          borderWidth: "1px",
          borderColor:
            props.colorMode === "dark"
              ? "rgba(74, 85, 104, 0.3)"
              : "rgba(226, 232, 240, 0.7)",
          color: props.colorMode === "dark" ? "white" : "gray.800",
          _hover: {
            bg:
              props.colorMode === "dark"
                ? "rgba(45, 55, 72, 0.7)"
                : "rgba(255, 255, 255, 0.9)",
            transform: "translateY(-2px)",
            boxShadow: "lg",
          },
          _active: {
            transform: "translateY(0)",
            boxShadow: "md",
          },
          transition: "all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
        }),
      },
    },
  },
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ColorModeScript initialColorMode={theme.config.initialColorMode} />
      </head>
      <body className={inter.className} suppressHydrationWarning>
        <ChakraProvider theme={theme} colorModeManager={colorModeManager}>
          <ErrorBoundary>
            {/* Add a subtle container for the main content */}
            <Box minH="100vh">{children}</Box>
            <ToastContainer position="bottom-right" autoClose={5000} />
          </ErrorBoundary>
        </ChakraProvider>
      </body>
    </html>
  );
}
