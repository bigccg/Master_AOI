import { createContext, useContext } from "react";
import { act, render, screen } from "@testing-library/react";
import LayoutDrawer from "@/Layout/LayoutDrawer/Layout.Drawer";

// jsdom has no matchMedia (next-themes and the theme switcher read it).
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

const Ctx = createContext("default");
const ReadCtx = ({ testId }: { testId: string }) => <span data-testid={testId}>{useContext(Ctx)}</span>;

// Async act: the MUI bridge re-reads the theme colors when next-themes sets
// <html data-theme> (a MutationObserver callback), so let that settle.
const renderLayout = () =>
  act(async () => {
    render(
    <LayoutDrawer
      basename="/"
      providers={(c) => <Ctx.Provider value="x">{c}</Ctx.Provider>}
      appBarActions={
        <>
          <button type="button">adm</button>
          <ReadCtx testId="appbar-ctx" />
        </>
      }
      overlay={<div data-testid="ov" />}
    >
      <ReadCtx testId="child-ctx" />
    </LayoutDrawer>,
    );
  });

test("providers wrap the page content", async () => {
  await renderLayout();
  expect(screen.getByTestId("child-ctx")).toHaveTextContent("x");
});

test("providers also wrap the app bar", async () => {
  await renderLayout();
  expect(screen.getByTestId("appbar-ctx")).toHaveTextContent("x");
});

test("appBarActions render in the app bar", async () => {
  await renderLayout();
  const btn = screen.getByRole("button", { name: "adm" });
  expect(btn.closest("[data-testid='app-bar']")).not.toBeNull();
});

test("overlay renders outside the main content", async () => {
  await renderLayout();
  const ov = screen.getByTestId("ov");
  expect(ov.closest("[data-testid='app-main']")).toBeNull();
});

// Wide page content (tables, filter rows) must scroll inside <main>, never push
// the layout past the screen or squeeze the drawer (user 2026-12-07: the
// sidebar "pushed the UI off screen" and the logo ran into the menu button).
// jsdom has no layout, so the flex rules that guarantee it are checked.
test("wide content cannot widen the page or shrink the drawer", async () => {
  await renderLayout();
  const main = screen.getByTestId("app-main");
  const column = main.parentElement as HTMLElement; // app bar + main
  const drawer = column.previousElementSibling as HTMLElement;
  expect(column).toHaveClass("min-w-0"); // flex item may be narrower than its content
  expect(drawer).toHaveClass("shrink-0"); // keeps its w-68 / w-20
  expect(main).toHaveClass("min-w-0");
});
