import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PlaygroundPage from "@/app/playground/page";

describe("playground", () => {
  it("renders the heading and a loading placeholder before the editor chunk arrives", () => {
    render(<PlaygroundPage />);
    expect(screen.getByRole("heading", { name: "Playground" })).toBeDefined();
    expect(screen.getByLabelText("Loading editor")).toBeDefined();
  });
});
