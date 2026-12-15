import { createElement, type ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ isSystemAdmin: false, roles: ["teacher"], destinations: [] as string[] }));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  redirect: vi.fn(),
  Outlet: () => null,
  useNavigate: () => vi.fn(),
  useRouterState: () => "/dashboard",
  Link: ({ to }: { to: string }) => { state.destinations.push(to); return null; },
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}), useQuery: () => ({ data: [] }) }));
vi.mock("@/lib/school-context", () => ({
  SchoolProvider: ({ children }: { children: ReactNode }) => children,
  useSchool: () => ({ schools: [], school: null, email: "", roles: state.roles, isSystemAdmin: state.isSystemAdmin }),
  ROLE_LABELS: {
    system_admin: "System Administrator",
    school_admin: "School Administrator",
    teacher: "Teacher",
  },
}));

import { Route } from "@/routes/_authenticated/route";

/** The sidebar keeps every group collapsed until it is opened, so open them all before reading the links. */
function navigationDestinations() {
  const component = Route.options.component;
  if (!component) throw new Error("Authenticated shell is missing");
  const { unmount } = render(createElement(component));
  for (const group of screen.getAllByRole("button", { expanded: false })) {
    fireEvent.click(group);
  }
  const destinations = [...state.destinations];
  unmount();
  return destinations;
}

describe("School planning navigation", () => {
  beforeEach(() => { state.destinations = []; state.isSystemAdmin = false; state.roles = ["teacher"]; });
  afterEach(() => { cleanup(); });

  it.each(["teacher", "school_admin"])("omits standalone planning links without widening AI access for %s", (role) => {
    state.roles = [role];
    const destinations = navigationDestinations();
    expect(destinations).not.toContain("/planning");
    expect(destinations).not.toContain("/records-of-work");
    expect(destinations).not.toContain("/curriculum-planner");
  });

  it("keeps platform curriculum planning available to system administrators", () => {
    state.roles = ["system_admin"];
    state.isSystemAdmin = true;
    const destinations = navigationDestinations();
    expect(destinations).not.toContain("/planning");
    expect(destinations).not.toContain("/records-of-work");
    expect(destinations).toContain("/curriculum-planner");
  });
});
