import { useState } from "react";
import { link, navigate } from "../hooks/navigation";
import { roles, statuses, type AgreementRecord, type Workspace } from "../types/accord";
import {
  actionNames,
  agreementId,
  claim,
  cutoff,
  date,
  eligible,
  roleNames,
  roleOf,
  summarize,
} from "../utils/agreements";
import { Activity } from "../components/Activity";
import { Amount, Dialog, Empty, Heading, Icon, Status } from "../components/common";

const createLink = (
  <a className="primary" href={link("create")}>
    <Icon name="plus" />
    New agreement
  </a>
);
function Register({ workspace, rows }: { workspace: Workspace; rows: AgreementRecord[] }) {
  const { account, now } = workspace;
  return (
    <table className="register" aria-label="Agreements">
      <thead>
        <tr>
          <th>Agreement</th>
          <th>Your role</th>
          <th>Status</th>
          <th className="numeric">Agreed payment</th>
          <th>Deadline (UTC)</th>
          <th>Next action</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((a) => {
          const role = roleOf(a, account);
          const method = eligible(a, role, now)[0];
          const due = cutoff(a);
          const expired = due && due.at <= now;
          const to = link("details", a.id);
          return (
            <tr key={String(a.id)}>
              <th scope="row">
                <a href={to} className="row-link">
                  <span className="id">#{String(a.id)}</span>
                  <bdi title={a.title}>{a.title}</bdi>
                </a>
              </th>
              <td className="row-role">
                <span className="mobile">#{String(a.id)} · </span>
                {roleNames[role]}
              </td>
              <td className="row-status">
                <Status status={a.status} />
              </td>
              <td className="numeric">
                <Amount value={a.amount} />
              </td>
              <td className={"deadline" + (expired ? " expired" : "")}>
                {due ? (
                  <>
                    <time title={date(due.at) + " UTC"}>
                      {date(
                        due.at,
                        date(due.at, "date").slice(-4) === date(now, "date").slice(-4) ? "day" : "date",
                      )}{" "}
                      <span>{date(due.at, "time")}</span>
                      <span className="mobile"> UTC</span>
                    </time>
                    <small>
                      {due.name}
                      {expired ? " expired" : ""}
                    </small>
                  </>
                ) : (
                  "Closed"
                )}
              </td>
              <td className="next">
                <a href={to} className={method ? "" : "quiet"}>
                  {method === "approveDeliverable"
                    ? "Review delivery"
                    : (actionNames[method] ?? "View record")}
                  <Icon name="chevron-right" size={15} />
                </a>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Overview({ workspace, activity }: { workspace: Workspace; activity: boolean }) {
  const { assigned, locked, claims, attention, custody, available, withdrawn } = summarize(workspace);
  return (
    <>
      <Heading action={createLink}>Overview</Heading>
      {workspace.discoveryIncomplete && (
        <p role="status">Showing agreements from the latest 32 public IDs. Account totals are incomplete.</p>
      )}
      <section className="balances" aria-label="Escrow summary" aria-live="polite">
        <div>
          <h2><Icon name="lock" />Locked in escrow</h2>
          <span className="scope">Across all your roles</span>
          {workspace.discoveryIncomplete ? <p>Total unavailable</p> : <Amount value={custody} />}
          {locked.length ? (
            <a href={link("agreements", undefined, { status: "Locked" })}>
              View {locked.length} agreement{locked.length === 1 ? "" : "s"}
              <Icon name="arrow-right" size={15} />
            </a>
          ) : null}
        </div>
        <div>
          <h2><Icon name="arrow-down-left" />Available to withdraw</h2>
          <span className="scope">For your wallet</span>
          {workspace.discoveryIncomplete ? <p>Total unavailable</p> : <Amount value={available} />}
          {claims.length ? (
            <a
              href={
                claims.length === 1
                  ? link("details", claims[0].id)
                  : link("agreements", undefined, { status: "Claimable" })
              }
            >
              {claims.length === 1 ? "Review withdrawal" : "View your " + claims.length + " claims"}
              <Icon name="arrow-right" size={15} />
            </a>
          ) : null}
        </div>
      </section>
      {workspace.liabilities !== undefined && (
        <dl className="totals">
          <div>
            <dt>Withdrawn by this wallet</dt>
            <dd>{workspace.discoveryIncomplete ? "Total unavailable" : <Amount value={withdrawn} />}</dd>
          </div>
          <div>
            <dt>Contract liabilities</dt>
            <dd><Amount value={workspace.liabilities} /></dd>
          </div>
        </dl>
      )}
      <nav className="tabs" aria-label="Overview">
        <a href={link("overview")} aria-current={!activity ? "page" : undefined}>
          Needs attention <span>{attention.length}</span>
        </a>
        <a href={link("activity")} aria-current={activity ? "page" : undefined}>
          Activity
        </a>
        <time title="Latest block time in UTC">
          {date(workspace.now, "date")}
          <span> · {date(workspace.now, "time")} UTC</span>
        </time>
      </nav>
      {activity ? (
        <Activity records={assigned} issue={workspace.activityIssue} overview />
      ) : attention.length ? (
        <Register workspace={workspace} rows={attention} />
      ) : (
        <Empty title={assigned.length ? "No decisions due" : "No agreements yet"}>
          <p>
            {assigned.length
              ? claims.length ? "You can still withdraw your available funds." : "No open agreements need action from this wallet."
              : "Create an agreement or switch to a wallet the client assigned."}
          </p>
          <a href={link("agreements")}>View agreements</a>
        </Empty>
      )}
    </>
  );
}

export function Lookup({ workspace, missing = false, live = false }: { workspace: Workspace; missing?: boolean; live?: boolean }) {
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <>
      {missing && (
        <>
          <h1>Agreement unavailable</h1>
          <p>
            Check the public ID or <a href={link("agreements")}>return to agreements</a>.
          </p>
        </>
      )}
      <button
        className="text"
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        Look up public ID
      </button>
      {open && (
        <Dialog title="Look up public ID" onClose={() => setOpen(false)}>
          <p>Any wallet can view an agreement. Only eligible actions will appear.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.elements.namedItem("agreementId") as HTMLInputElement;
              const id = input.value.trim().replace(/^#/, "");
              const found = agreementId(id);
              if (!found || (live ? workspace.count !== undefined && found > workspace.count
                : !workspace.records.some((a) => a.id === found))) {
                setError("No record found. Check the ID and try again.");
                input.focus();
                return;
              }
              setOpen(false);
              navigate(link("details", found));
            }}
          >
            <label>
              Agreement ID
              <input
                name="agreementId"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Enter an ID…"
                aria-invalid={!!error}
                aria-describedby="lookup-error"
              />
            </label>
            <span className="error" id="lookup-error" role="alert">
              {error}
            </span>
            <div className="buttons end">
              <button className="primary">Open agreement</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

export function Agreements({ workspace, query, live }: { workspace: Workspace; query: URLSearchParams; live: boolean }) {
  const { assigned } = summarize(workspace);
  const filters = {
    q: query.get("q") ?? "",
    status: query.get("status") ?? "",
    role: query.get("role") ?? "",
  };
  const { q, status, role } = filters;
  function set(name: string, value: string) {
    navigate(link("agreements", undefined, { ...filters, [name]: value }), true);
  }
  const term = q.trim().toLowerCase();
  const rows = assigned.filter((a) => {
    const mine = roleOf(a, workspace.account);
    return (
      (!role || role === mine) &&
      (!status ||
        status === a.status ||
        (status === "Locked" && a.escrow.locked > 0n) ||
        (status === "Claimable" && claim(a, mine) > 0n)) &&
      [a.title, "#" + a.id, a.client, a.provider, a.arbiter].some((field) =>
        field.toLowerCase().includes(term),
      )
    );
  });
  return (
    <>
      <Heading action={createLink}>Agreements</Heading>
      {workspace.discoveryIncomplete && (
        <p role="status">Showing the latest 32 public IDs. Use public lookup for older agreements.</p>
      )}
      <div className="filters">
        <div className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            name="q"
            placeholder="Search title, ID or address…"
            spellCheck={false}
            autoComplete="off"
            value={q}
            aria-label="Search agreements"
            onChange={(e) => set("q", e.target.value)}
          />
        </div>
        <select
          name="status"
          className={status ? "filtered" : undefined}
          value={status}
          aria-label="Status or balance"
          onChange={(e) => set("status", e.target.value)}
        >
          <option value="">All statuses</option>
          <optgroup label="Status">
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </optgroup>
          <optgroup label="Balance">
            <option value="Locked">Locked escrow</option>
            <option value="Claimable">My claims</option>
          </optgroup>
        </select>
        <select
          name="role"
          className={role ? "filtered" : undefined}
          value={role}
          aria-label="Your role"
          onChange={(e) => set("role", e.target.value)}
        >
          <option value="">All roles</option>
          {roles.map((r) => (
            <option value={r} key={r}>
              {roleNames[r]}
            </option>
          ))}
        </select>
        <span className="count" role="status">
          {rows.length} result{rows.length === 1 ? "" : "s"}
        </span>
        <Lookup workspace={workspace} live={live} />
      </div>
      {rows.length ? (
        <Register workspace={workspace} rows={rows} />
      ) : assigned.length ? (
        <Empty title="No matching agreements">
          <p>Try another title, ID or address, or change the filters.</p>
          <button className="text" onClick={() => navigate(link("agreements"), true)}>
            Clear filters
          </button>
        </Empty>
      ) : (
        <Empty title="No assigned agreements">
          <p>Check the connected wallet or look up an agreement by its public ID.</p>
        </Empty>
      )}
    </>
  );
}
