import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PlaygroundPage from "@/app/playground/page";

describe("playground", () => {
  it("renders the empty playground", () => {
    render(<PlaygroundPage />);
    expect(screen.getByRole("heading", { name: "Playground" })).toBeDefined();
    expect(screen.getByTestId("playground-empty")).toBeDefined();
  });
});
