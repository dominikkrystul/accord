import { useState } from "react";
import {
  claimable,
  upcoming,
  date,
  locked,
  mine,
  now,
  roles,
  short,
  states,
  type Agreement,
} from "./fixtures";
import { Amount, Heading, History, Icon, link, More, query, Status } from "./common";

export const create = (
  <a href={link("create")} className="button">
    <Icon name="plus" size={17} />
    New agreement
  </a>
);

const withLocks = mine.filter((a) => a.locked);
const claims = mine.filter((a) => a.mine);

export function Overview({ showActivity = false }: { showActivity?: boolean }) {
  return (
    <>
      <h1 className="sr">Overview</h1>
      <div className="balances">
        <div>
          <span>Locked in escrow</span>
          <Amount value={locked} />
          <More to={link("agreements", undefined, "&status=Locked")}>
            View {withLocks.length} agreements
          </More>
        </div>
        <div>
          <span>Available to withdraw</span>
          <Amount value={claimable} />
          {claims.length > 0 && (
            <More
              to={
                claims.length === 1
                  ? link("details", claims[0].id)
                  : link("agreements", undefined, "&status=Claimable")
              }
            >
              Review withdrawal
            </More>
          )}
        </div>
        {create}
      </div>
      <nav className="views" aria-label="Overview">
        <a href={link("overview")} aria-current={!showActivity ? "page" : undefined}>
          Needs attention <span>{upcoming.length}</span>
        </a>
        <a href={link("activity")} aria-current={showActivity ? "page" : undefined}>
          Activity
        </a>
        <time dateTime={new Date(now).toISOString()}>
          {new Intl.DateTimeFormat("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          }).format(now)}
        </time>
      </nav>
      {showActivity ? <History /> : <Table rows={upcoming} compact />}
    </>
  );
}

function Table({ rows, compact = false }: { rows: Agreement[]; compact?: boolean }) {
  return (
    <table className={"agreements" + (compact ? " compact" : "")} aria-label="Agreements in test ETH">
      <thead>
        <tr>
          <th>Agreement</th>
          <th>Your role</th>
          {!compact && <th>Other parties</th>}
          <th>Status</th>
          <th className="numeric">Agreed amount</th>
          <th>
            Deadline <span>(UTC)</span>
          </th>
          <th>Next action</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((a) => (
          <tr key={a.id}>
            <td className="record">
              <span>#{a.id}</span>
              <strong>{a.title}</strong>
            </td>
            <td className="role">
              <span>#{a.id} · </span>
              {a.role}
            </td>
            {!compact && (
              <td className="others">
                {a.parties.map((p, i) =>
                  roles[i] === a.role ? null : (
                    <small key={p}>
                      <span>{["Client", "Provider", "Arbiter"][i]}</span> {short(p)}
                    </small>
                  ),
                )}
              </td>
            )}
            <td className="state">
              <Status status={a.status} />
            </td>
            <td className="numeric">
              <Amount value={a.amount} />
            </td>
            <td className="deadline">
              {a.terminal ? (
                "Closed"
              ) : (
                <time dateTime={new Date(a.deadline).toISOString()}>
                  {date(a.deadline)}{" "}
                  <span>
                    {date(a.deadline, "time")}
                    <span className="zone"> UTC</span>
                  </span>
                </time>
              )}
            </td>
            <td className={a.actions.length ? "next" : "next closed"}>
              <a className="textLink" href={link("details", a.id)}>
                {a.task}
                <span className="sr"> for {a.title}</span>
              </a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Agreements() {
  const [q, setQ] = useState(query.get("q") || "");
  const [role, setRole] = useState(query.get("role") || "");
  const [state, setState] = useState(query.get("status") || "");
  function change(key: string, value: string, set: (s: string) => void) {
    set(value);
    const url = new URL(location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    history.replaceState(null, "", url);
  }
  const source = state === "Locked" ? withLocks : state === "Claimable" ? claims : mine;
  const term = q.trim().toLowerCase();
  const list = source.filter(
    (a) =>
      (!role || a.role === role) &&
      (source !== mine || !state || a.status === state) &&
      [a.title, "#" + a.id, ...a.parties].some((s) => s.toLowerCase().includes(term)),
  );
  return (
    <>
      <Heading action={create}>Agreements</Heading>
      <div className="filters">
        <label className="search">
          <Icon name="search" size={17} />
          <input
            aria-label="Search agreements"
            name="search"
            spellCheck={false}
            autoComplete="off"
            type="search"
            placeholder="Search title, ID or address…"
            value={q}
            onChange={(e) => change("q", e.target.value, setQ)}
          />
        </label>
        <select
          aria-label="Status or balance"
          name="status"
          value={state}
          onChange={(e) => change("status", e.target.value, setState)}
        >
          <option value="">All statuses</option>
          <optgroup label="Balance">
            <option value="Locked">Locked in escrow</option>
            <option value="Claimable">Claimable</option>
          </optgroup>
          <optgroup label="Status">
            {states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </optgroup>
        </select>
        <select
          aria-label="Your role"
          name="role"
          value={role}
          onChange={(e) => change("role", e.target.value, setRole)}
        >
          <option value="">All roles</option>
          {roles.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <span role="status">
          {list.length} {list.length === 1 ? "result" : "results"}
        </span>
        <More to={link("public")}>Look up public ID</More>
      </div>
      {list.length ? (
        <Table rows={list} />
      ) : (
        <div className="empty">
          <h2>No matching agreements</h2>
          <p>Try a different title or remove a filter.</p>
          <More to={link("agreements")}>Clear filters</More>
        </div>
      )}
    </>
  );
}
