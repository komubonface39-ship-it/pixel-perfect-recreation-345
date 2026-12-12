import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { StreamSelect } from "@/components/stream-select";
import { streamValue } from "@/lib/class-match";

afterEach(cleanup);
beforeAll(() => {
  // jsdom has no scrolling implementation; the real browser does.
  Element.prototype.scrollIntoView = vi.fn();
});

function RegistrationStream() {
  const [stream, setStream] = useState("");
  return <><StreamSelect allowTyping schoolId={undefined} grade="Grade 7" value={stream} onChange={setStream} /><output data-testid="saved-stream">{JSON.stringify(streamValue(stream))}</output></>;
}

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RegistrationStream /></QueryClientProvider>);
}

describe("registration stream values", () => {
  it("accepts a typed stream that is not in the school's class choices", () => {
    setup();
    fireEvent.change(screen.getByRole("textbox", { name: "Stream name" }), { target: { value: "East" } });
    expect(screen.getByTestId("saved-stream").textContent).toBe('"East"');
  });

  it("selecting No stream clears a typed stream and saves null", async () => {
    setup();
    fireEvent.change(screen.getByRole("textbox", { name: "Stream name" }), { target: { value: "East" } });
    fireEvent.click(screen.getByRole("combobox", { name: "Choose stream" }));
    fireEvent.click(await screen.findByRole("option", { name: "No stream" }));
    expect(screen.getByTestId("saved-stream").textContent).toBe("null");
  });

  it("typing No stream saves no stream rather than an artificial stream name", () => {
    setup();
    fireEvent.change(screen.getByRole("textbox", { name: "Stream name" }), { target: { value: "No stream" } });
    expect(screen.getByTestId("saved-stream").textContent).toBe("null");
  });
});