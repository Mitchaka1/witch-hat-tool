import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SymbolBrowser from "./SymbolBrowser";

// Exercise the real 60-card grid, including on slower shared test workers.
const renderOptions = { timeout: 20_000 };

beforeEach(() => {
  // jsdom has dialog elements but does not implement the modal or scrolling APIs.
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) { this.open = true; },
    close(this: HTMLDialogElement) { this.open = false; },
    scrollTo: vi.fn(),
  });
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

function dialog() {
  return within(screen.getByRole("dialog"));
}

it("puts a short demo next to the first lesson and ignores unknown symbol keys", renderOptions, () => {
  window.history.replaceState(null, "", "/?symbol=unknown");
  render(<SymbolBrowser />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  const hero = within(screen.getByRole("heading", { name: "Symbol Library" }).parentElement!);
  expect(hero.getByRole("link", { name: /Watch demo.*49s/ })).toHaveAttribute("href", "/demo");
  expect(hero.getByRole("link", { name: "Draw your first spell" })).toHaveAttribute("href", "/study?spell=watershot");
  expect(screen.getByRole("link", { name: /Wiki.*manga spoilers/i })).toBeVisible();
});

it("opens a shared symbol with lore folded, resets spoilers on paging and closes in place", renderOptions, () => {
  window.history.replaceState(null, "", "/?ref=post&symbol=sign-vision");
  render(<SymbolBrowser />);
  expect(dialog().getByRole("heading", { name: "Vision" })).toBeVisible();
  expect(dialog().getByText(/aid sight/)).toBeVisible();
  expect(dialog().getByText(/Qifrey/)).not.toBeVisible();
  expect(dialog().getByRole("link", { name: /Wiki.*manga spoilers/i })).toBeVisible();
  fireEvent.click(dialog().getByText(/Lore.*Manga spoilers/));
  expect(dialog().getByText(/Qifrey/)).toBeVisible();
  fireEvent.click(dialog().getByRole("button", { name: "Previous symbol" }));
  expect(location.search).toBe("?ref=post&symbol=sign-eye");
  expect(dialog().getByText(/Euini/)).not.toBeVisible();
  fireEvent.click(dialog().getByRole("button", { name: "Close details" }));
  expect(location.search).toBe("?ref=post");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("shares only the current symbol, never filters, hash or referral parameters", renderOptions, async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Denied"));
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  window.history.replaceState(null, "", "/?ref=post#start");
  render(<SymbolBrowser />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "repetition" } });
  fireEvent.click(screen.getByLabelText("Study Repetition sigil"));
  fireEvent.click(dialog().getByRole("button", { name: "Copy link" }));
  expect(await dialog().findByText("Link copied")).toBeVisible();
  expect(writeText).toHaveBeenCalledWith(location.origin + "/?symbol=sigil-repetition");
  // Wrap to the other Repetition plate, skipping spell references between them.
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowLeft" });
  expect(location.search).toBe("?ref=post&symbol=sign-repetition");
  fireEvent.click(dialog().getByRole("button", { name: "Copy link" }));
  const fallback = await dialog().findByLabelText("Select and copy this link");
  expect(fallback).toHaveValue(location.origin + "/?symbol=sign-repetition");
  fireEvent.keyDown(fallback, { key: "ArrowRight" });
  expect(location.search).toBe("?ref=post&symbol=sign-repetition");
});

it("restores the filtered grid and scroll after paging, reloading and pressing Back once", renderOptions, async () => {
  const view = render(<SymbolBrowser />);
  const sigils = () => within(screen.getByRole("group", { name: "Symbol type" })).getByRole("button", { name: /^Sigils/ });
  fireEvent.click(sigils());
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "air" } });
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "wind" } });
  vi.stubGlobal("scrollY", 620);
  fireEvent.click(screen.getByLabelText("Study Wind Underfoot sigil"));
  fireEvent.click(dialog().getByRole("button", { name: "Next symbol" }));
  expect(location.search).toBe("?symbol=sigil-whorling_winds");
  view.unmount();
  vi.stubGlobal("scrollY", 0);
  render(<SymbolBrowser />);
  expect(dialog().getByRole("heading", { name: "Whorling Winds" })).toBeVisible();
  await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith(0, 620));
  vi.mocked(window.scrollTo).mockClear();
  window.history.back();
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(location.search).toBe("");
  expect(sigils()).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("combobox")).toHaveValue("air");
  expect(screen.getByRole("searchbox")).toHaveValue("wind");
  await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith(0, 620));
  window.history.forward();
  expect(await screen.findByRole("dialog", { name: "Whorling Winds" })).toBeVisible();
  fireEvent.click(dialog().getByRole("button", { name: "Close details" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(location.search).toBe("");
});
