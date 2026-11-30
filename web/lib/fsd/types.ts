export type FsdRole = { role: string; canDo: string };

export type FsdRequirement = {
  id: string;
  name: string;
  priority: "must" | "should" | "could";
  behavior: string;
  inputs: string;
  outputs: string;
  rules: string;
};

export type FsdScreen = {
  name: string;
  purpose: string;
  states: string;
};

export type FsdDataEntity = {
  entity: string;
  fields: string;
  relationships: string;
};

export type FsdIntegration = {
  system: string;
  dataFlow: string;
};

export type FsdFields = {
  documentTitle: string;
  projectName: string;
  purpose: string;
  scope: string;
  roles: FsdRole[];
  requirements: FsdRequirement[];
  screens: FsdScreen[];
  dataModel: FsdDataEntity[];
  nfrs: string[];
  integrations: FsdIntegration[];
  outOfScope: string[];
  assumptions: string[];
  openQuestions: string[];
  footerNote: string;
};

const DEFAULT_FOOTER =
  "Download this functional specification from your TechTivAI portal. Review, sign offline, and return the signed PDF to the email shown on this letterhead.";

export function defaultFsdFields(input?: {
  projectName?: string | null;
  purpose?: string | null;
  scope?: string | null;
}): FsdFields {
  const projectName = input?.projectName?.trim() || "Client engagement";
  return {
    documentTitle: "Functional Specification Document",
    projectName,
    purpose:
      input?.purpose?.trim() ||
      `Define the build-ready behaviour for ${projectName} so estimates and change requests can reference stable requirement IDs.`,
    scope:
      input?.scope?.trim() ||
      "This document covers the functional behaviour agreed for the initial delivery. Items listed under Out of scope are excluded unless added by a change order.",
    roles: [
      { role: "Client admin", canDo: "Configure settings, invite users, approve deliverables." },
      { role: "End user", canDo: "Use the primary workflows described in the requirements." },
      { role: "TechTivAI operator", canDo: "Deploy, monitor, and support the delivered system." },
    ],
    requirements: [
      {
        id: "FR-1",
        name: "Core workflow",
        priority: "must",
        behavior: "Users can complete the primary workflow end to end without manual workarounds.",
        inputs: "Authenticated user session and required form fields.",
        outputs: "Persisted record and confirmation in the UI.",
        rules: "Validate required fields; show clear errors; prevent duplicate submits.",
      },
    ],
    screens: [
      {
        name: "Primary workspace",
        purpose: "Run the core workflow",
        states: "empty, loading, populated, error",
      },
    ],
    dataModel: [
      {
        entity: "PrimaryRecord",
        fields: "id: uuid, status: text, createdAt: datetime, updatedAt: datetime",
        relationships: "belongs to Client / User",
      },
    ],
    nfrs: [
      "Pages load in under 3 seconds on a typical broadband connection.",
      "Access is authenticated; client data is private to the account.",
      "Works on current Chrome, Safari, and Edge desktop browsers.",
    ],
    integrations: [],
    outOfScope: ["Features not listed in the requirements above."],
    assumptions: ["Client provides timely access, feedback, and credentials."],
    openQuestions: [],
    footerNote: DEFAULT_FOOTER,
  };
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function asRoles(value: unknown): FsdRole[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const role = typeof row.role === "string" ? row.role.trim() : "";
      const canDo = typeof row.canDo === "string" ? row.canDo.trim() : "";
      if (!role && !canDo) return null;
      return { role: role || "Role", canDo };
    })
    .filter((row): row is FsdRole => row != null);
}

function asRequirements(value: unknown): FsdRequirement[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const priorityRaw =
        typeof row.priority === "string" ? row.priority.trim().toLowerCase() : "must";
      const priority =
        priorityRaw === "should" || priorityRaw === "could" ? priorityRaw : "must";
      const id =
        typeof row.id === "string" && row.id.trim()
          ? row.id.trim()
          : `FR-${index + 1}`;
      const name = typeof row.name === "string" ? row.name.trim() : "";
      const behavior = typeof row.behavior === "string" ? row.behavior.trim() : "";
      if (!name && !behavior) return null;
      return {
        id,
        name: name || id,
        priority,
        behavior,
        inputs: typeof row.inputs === "string" ? row.inputs.trim() : "",
        outputs: typeof row.outputs === "string" ? row.outputs.trim() : "",
        rules: typeof row.rules === "string" ? row.rules.trim() : "",
      };
    })
    .filter((row): row is FsdRequirement => row != null);
}

function asScreens(value: unknown): FsdScreen[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const name = typeof row.name === "string" ? row.name.trim() : "";
      if (!name) return null;
      return {
        name,
        purpose: typeof row.purpose === "string" ? row.purpose.trim() : "",
        states: typeof row.states === "string" ? row.states.trim() : "",
      };
    })
    .filter((row): row is FsdScreen => row != null);
}

function asDataModel(value: unknown): FsdDataEntity[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const entity = typeof row.entity === "string" ? row.entity.trim() : "";
      if (!entity) return null;
      return {
        entity,
        fields: typeof row.fields === "string" ? row.fields.trim() : "",
        relationships:
          typeof row.relationships === "string" ? row.relationships.trim() : "",
      };
    })
    .filter((row): row is FsdDataEntity => row != null);
}

function asIntegrations(value: unknown): FsdIntegration[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const system = typeof row.system === "string" ? row.system.trim() : "";
      if (!system) return null;
      return {
        system,
        dataFlow: typeof row.dataFlow === "string" ? row.dataFlow.trim() : "",
      };
    })
    .filter((row): row is FsdIntegration => row != null);
}

export function normalizeFsdFields(raw: unknown): FsdFields {
  const base = defaultFsdFields();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Record<string, unknown>;

  const roles = asRoles(data.roles);
  const requirements = asRequirements(data.requirements);
  const screens = asScreens(data.screens);
  const dataModel = asDataModel(data.dataModel);
  const integrations = asIntegrations(data.integrations);

  return {
    documentTitle:
      typeof data.documentTitle === "string" && data.documentTitle.trim()
        ? data.documentTitle.trim()
        : base.documentTitle,
    projectName:
      typeof data.projectName === "string" && data.projectName.trim()
        ? data.projectName.trim()
        : base.projectName,
    purpose:
      typeof data.purpose === "string" && data.purpose.trim()
        ? data.purpose.trim()
        : base.purpose,
    scope:
      typeof data.scope === "string" && data.scope.trim()
        ? data.scope.trim()
        : base.scope,
    roles: roles.length ? roles : base.roles,
    requirements: requirements.length ? requirements : base.requirements,
    screens: screens.length ? screens : base.screens,
    dataModel: dataModel.length ? dataModel : base.dataModel,
    nfrs: asStringArray(data.nfrs).length ? asStringArray(data.nfrs) : base.nfrs,
    integrations,
    outOfScope: asStringArray(data.outOfScope).length
      ? asStringArray(data.outOfScope)
      : base.outOfScope,
    assumptions: asStringArray(data.assumptions).length
      ? asStringArray(data.assumptions)
      : base.assumptions,
    openQuestions: asStringArray(data.openQuestions),
    footerNote:
      typeof data.footerNote === "string" && data.footerNote.trim()
        ? data.footerNote.trim()
        : base.footerNote,
  };
}

/** Renumber FR-1… in display order after admin edits. */
export function renumberRequirements(
  requirements: FsdRequirement[],
): FsdRequirement[] {
  return requirements.map((req, index) => ({
    ...req,
    id: `FR-${index + 1}`,
  }));
}
