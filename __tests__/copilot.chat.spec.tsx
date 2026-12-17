import { render, screen } from "@testing-library/react";
import ChatView from "@/components/copilot/ChatView";

describe("copilot ChatView", () => {
  it("renders interviewer, candidate and copilot suggestion messages", () => {
    render(
      <ChatView
        messages={[
          { id: "1", role: "interviewer", text: "Tell me about a migration" },
          { id: "2", role: "candidate", text: "We split a monolith" },
          {
            id: "3",
            role: "copilot",
            suggestion: {
              outline: ["Open with the monolith"],
              keyPoints: ["Cache reads"],
              followUpQuestions: ["How big was the team?"],
              generatedBy: "ollama/qwen3:30b-a3b",
            },
          },
        ]}
      />,
    );

    expect(screen.getByText("Tell me about a migration")).toBeInTheDocument();
    expect(screen.getByText("We split a monolith")).toBeInTheDocument();
    expect(screen.getByText("Open with the monolith")).toBeInTheDocument();
    expect(screen.getByText(/ollama\/qwen3:30b-a3b/)).toBeInTheDocument();
    expect(screen.getAllByText("Interviewer")).toHaveLength(1);
    expect(screen.getAllByText("You")).toHaveLength(1);
    expect(screen.getAllByText("Copilot")).toHaveLength(1);
  });

  it("shows a pending copilot message and the empty hint", () => {
    const { rerender } = render(
      <ChatView messages={[]} emptyHint="Nothing yet" />,
    );
    expect(screen.getByText("Nothing yet")).toBeInTheDocument();

    rerender(
      <ChatView messages={[{ id: "p", role: "copilot", pending: true }]} />,
    );
    expect(screen.getByText("Thinking…")).toBeInTheDocument();
  });
});
