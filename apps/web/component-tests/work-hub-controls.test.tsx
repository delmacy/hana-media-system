import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getWorkHubFixture } from "../features/work-hub/work-hub-model";
import { WorkHubExperience } from "../features/work-hub/work-hub-experience";
import { expect, test, vi } from "vitest";

const navigation = vi.hoisted(() => ({ push: vi.fn(), back: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));

function renderWorkHub() {
  const work = getWorkHubFixture("fixture-moonlit-station");
  if (!work) throw new Error("Synthetic Work Hub fixture is missing");
  return render(<WorkHubExperience work={work} backHref="/dev/catalogo" canPlay={false} />);
}

test("Work Hub tab buttons select content, and arrow keys move focus to the next tab", async () => {
  const user = userEvent.setup();
  renderWorkHub();

  const castTab = screen.getByRole("tab", { name: "Elenco" });
  await user.click(castTab);
  expect(castTab).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("Aoi Sato (fixture)")).toBeVisible();

  await user.keyboard("{ArrowRight}");
  const aboutTab = screen.getByRole("tab", { name: "Sobre" });
  expect(aboutTab).toHaveAttribute("aria-selected", "true");
  expect(aboutTab).toHaveFocus();
  expect(screen.getByText(/Comentário editorial sintético/)).toBeVisible();

  await user.keyboard("{End}");
  expect(screen.getByRole("tab", { name: "Relacionados" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("button", { name: "Abrir ficha demonstrativa" })).toBeVisible();
});

test("related-work button navigates to its matching fiche", async () => {
  const user = userEvent.setup();
  renderWorkHub();
  await user.click(screen.getByRole("tab", { name: "Relacionados" }));
  await user.click(screen.getByRole("button", { name: "Abrir ficha demonstrativa" }));

  expect(navigation.push).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("/dev/obra/fixture-blue-postcard?returnTo="));
});

test("episode view buttons switch between CARD-002 and the progress experiment", async () => {
  const user = userEvent.setup();
  renderWorkHub();

  await user.click(screen.getByRole("button", { name: "Anéis experimentais" }));
  expect(screen.getByRole("region", { name: "Experimento visual: progresso circular dos episódios" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Cartões atuais" }));
  expect(screen.queryByRole("region", { name: "Experimento visual: progresso circular dos episódios" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Episódio 1: indisponível" })).toBeVisible();
});

test("Work Hub return control uses its safe local fallback when no in-app referrer exists", async () => {
  const user = userEvent.setup();
  renderWorkHub();

  await user.click(screen.getByRole("link", { name: "Voltar à origem" }));
  expect(navigation.push).toHaveBeenCalledExactlyOnceWith("/dev/catalogo");
});
