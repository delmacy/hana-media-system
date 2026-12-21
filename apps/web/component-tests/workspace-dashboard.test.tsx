import { describe,it,expect,vi } from "vitest";
import {render,screen,fireEvent,cleanup} from "@testing-library/react";
import {WorkspaceDashboard} from "../features/cinema/admin/workspace-dashboard";
describe("universe workspace dashboard",()=>{
 it("offers five distinct templates and opens existing workspaces without creating them",()=>{
  const open=vi.fn(),create=vi.fn();render(<WorkspaceDashboard universes={[]} unassignedCount={2} busy={false} open={open} create={create}/>);
  for(const name of ["Doramas","Animes","Donghua","Mangás","Minidramas","Mininovelas Online"])expect(screen.getByRole("button",{name:new RegExp("Criar "+name)})).toBeVisible();
  fireEvent.click(screen.getByRole("button",{name:/Criar Doramas/}));expect(create).toHaveBeenCalledWith("doramas");
  fireEvent.click(screen.getByRole("button",{name:/Sem universo/}));expect(open).toHaveBeenCalledWith("unassigned");cleanup();
 });
 it("shows counts and suppresses an already-used template; busy blocks navigation",()=>{
  const open=vi.fn();render(<WorkspaceDashboard universes={[{id:"d",name:"Meu acervo",workCount:50,themeKey:"doramas"}]} unassignedCount={0} busy={true} open={open} create={vi.fn()}/>);
  expect(screen.queryByRole("button",{name:/Criar Doramas/})).toBeNull();expect(screen.getByText("50 obras")).toBeVisible();const button=screen.getByRole("button",{name:/Meu acervo/});expect(button).toBeDisabled();fireEvent.click(button);expect(open).not.toHaveBeenCalled();cleanup();
 });
});
