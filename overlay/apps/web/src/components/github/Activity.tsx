import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { useState, useRef } from "react";
import { useGT, useLocale } from "gt-react";
import {
  ChevronDown,
  GitCommitHorizontal,
  CircleDot,
  MessageSquare,
  ArrowUpRight,
  X,
} from "lucide-react";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { activity, type Calendar, type Day, type Profile, useData, dateText } from "./data";
import { Status } from "./Status";
import { useGitHubSettings } from "./GitHubSettings";

const levels = ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];
const colors = [
  "var(--muted)",
  "color-mix(in oklab,var(--success) 32%,var(--muted))",
  "color-mix(in oklab,var(--success) 56%,var(--muted))",
  "color-mix(in oklab,var(--success) 79%,var(--muted))",
  "var(--success)",
];
function scrollToLatest(node: HTMLDivElement | null) {
  if (node) node.scrollLeft = node.scrollWidth;
}
function Heatmap({
  calendar,
  select,
  day,
}: {
  calendar: Calendar;
  select: (s: string) => void;
  day: string;
}) {
  const gt = useGT(),
    locale = useLocale();
  const hover = useRef<HTMLSpanElement>(null);
  function showDay(value: string) {
    if (hover.current) hover.current.textContent = value;
  }
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const weeks = calendar.contributionCalendar.weeks;
  const daysInRange = weeks.flatMap((w) => w.contributionDays);
  const lastDay = daysInRange.findLast((d) => d.date <= today)?.date;
  const summary = gt`${{ count: daysInRange.filter((d) => d.contributionCount > 0).length }} active days`;
  const month = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  const label = (d: Day) =>
    dateText(d.date, locale) + " · " + d.contributionCount.toLocaleString(locale);
  return (
    <>
      <div ref={scrollToLatest} className="overflow-x-auto py-1 [scrollbar-width:none]">
        <div
          className="grid min-w-[630px] gap-0.75 px-1"
          style={{ gridTemplateColumns: "repeat(" + weeks.length + ",minmax(0,1fr))" }}
        >
          {weeks.map(({ contributionDays: days }, i) => {
            const start = days.find((d) => d.date.endsWith("-01"));
            return (
              <div
                key={days[0]!.date}
                className="grid grid-cols-1 content-start gap-0.75"
                style={{ gridTemplateRows: "1.25rem repeat(7,auto)" }}
              >
                <span className="min-w-0 text-2xs text-muted-foreground">
                  {start && i < weeks.length - 2 ? month.format(new Date(start.date)) : null}
                </span>
                {days.map((d) => (
                  <button
                    type="button"
                    key={d.date}
                    aria-label={label(d)}
                    aria-pressed={d.date === day}
                    disabled={d.date > today}
                    className="aspect-square w-full cursor-pointer rounded-sm transition-transform hover:scale-125 hover:ring-1 hover:ring-foreground focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30 aria-pressed:ring-inset aria-pressed:ring-2 aria-pressed:ring-foreground"
                    style={{
                      backgroundColor: colors[levels.indexOf(d.contributionLevel)],
                      gridRow: d.weekday + 2,
                    }}
                    tabIndex={d.date === (day || lastDay) ? 0 : -1}
                    onKeyDown={(event) => {
                      const delta = (
                        { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 } as Record<
                          string,
                          number
                        >
                      )[event.key];
                      if (!delta) return;
                      event.preventDefault();
                      const buttons = event.currentTarget
                        .closest("section")
                        ?.querySelectorAll<HTMLButtonElement>("button[aria-pressed]");
                      buttons?.[daysInRange.indexOf(d) + delta]?.focus();
                    }}
                    onMouseEnter={() => showDay(label(d))}
                    onFocus={() => showDay(label(d))}
                    onBlur={() => showDay(summary)}
                    onMouseLeave={() => showDay(summary)}
                    onClick={() => select(day === d.date ? "" : d.date)}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 pt-2 text-xs text-muted-foreground">
        <span ref={hover}>{summary}</span>
        <div className="flex items-center gap-1">
          {gt`Less`}
          {colors.map((color) => (
            <span key={color} className="size-2.5 rounded-xs" style={{ backgroundColor: color }} />
          ))}
          {gt`More`}
        </div>
      </div>
    </>
  );
}
export function Activity({
  profile,
  refresh,
  open,
}: {
  profile: Profile | undefined;
  refresh: number;
  open: (name: string) => void;
}) {
  const gt = useGT(),
    locale = useLocale();
  const [settings] = useGitHubSettings();
  const [year] = useState(() => new Date().getUTCFullYear());
  const [period, choose] = useState(settings.calendarYear ? String(year) : "rolling");
  const [day, select] = useState("");
  const [all, expand] = useState(false);
  const calendar = useData<Calendar>("calendar?period=" + period, refresh);
  const daily = useData<Calendar>(day ? "calendar?period=" + day : null, refresh);
  const data = day ? daily.data : calendar.data;
  const entries = data ? activity(data) : [];
  const years = ["rolling", ...new Set([year, ...(profile?.years ?? [])].map(String))];
  const periodLabel = (value: string) => (value === "rolling" ? gt`Last 12 months` : value);
  const stats = data
    ? ([
        [gt`Commits`, data.totalCommitContributions, GitCommitHorizontal],
        [gt`Pull requests`, data.totalPullRequestContributions, PullRequestGlyph.pullRequest],
        [gt`Issues`, data.totalIssueContributions, CircleDot],
        [gt`Reviews`, data.totalPullRequestReviewContributions, MessageSquare],
      ] as const)
    : [];
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-border p-3 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-baseline gap-2 font-medium">
            <span className="text-xl tabular-nums">
              {calendar.data?.contributionCalendar.totalContributions.toLocaleString(locale) ?? "…"}
            </span>
            {gt`Contributions`}
          </h2>
          <Menu>
            <MenuTrigger render={<Button size="sm" variant="outline" />}>
              {periodLabel(period)}
              <ChevronDown />
            </MenuTrigger>
            <MenuPopup align="end">
              {years.map((y) => (
                <MenuItem
                  key={y}
                  onClick={() => {
                    choose(y);
                    select("");
                    expand(false);
                  }}
                >
                  {periodLabel(y)}
                </MenuItem>
              ))}
            </MenuPopup>
          </Menu>
        </div>
        <Status resource={calendar} />
        {calendar.data && (
          <Heatmap
            key={period}
            calendar={calendar.data}
            day={day}
            select={(s) => {
              select(s);
              expand(false);
            }}
          />
        )}
      </section>
      {day && (
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => select("")}>
            {dateText(day, locale)}
            <X />
          </Button>
          {daily.data?.contributionCalendar.totalContributions} <Status resource={daily} />
        </div>
      )}
      {data && (
        <>
          <div className="@container grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map(([label, count, Icon]) => (
              <div key={label} className="flex items-center gap-2 px-1 sm:px-2">
                <Icon size={16} className="text-muted-foreground" />
                <span className="text-muted-foreground">{label}</span>
                <strong className="ml-auto text-base font-medium tabular-nums">
                  {count.toLocaleString(locale)}
                </strong>
              </div>
            ))}
          </div>
          <div className="border-t border-border pt-5">
            <h2 className="mb-2 font-medium">{gt`Activity by repository`}</h2>
            {data.restrictedContributionsCount > 0 && (
              <div className="mb-1 flex items-center justify-between gap-2 px-2 py-1 text-xs text-muted-foreground">
                <span>{gt`Private contributions without details`}</span>
                <span className="tabular-nums">
                  {data.restrictedContributionsCount.toLocaleString(locale)}
                </span>
              </div>
            )}
            {data.contributionCalendar.totalContributions === 0 && (
              <p className="text-muted-foreground">{gt`No activity in this period.`}</p>
            )}
            {entries.slice(0, all ? undefined : 7).map(([name, value]) => {
              const row = (
                <>
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <span className="h-1.5 w-1/3 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-success"
                      style={{ width: (100 * value) / entries[0]![1] + "%" }}
                    />
                  </span>
                  <span className="w-12 text-right tabular-nums">
                    {value.toLocaleString(locale)}
                  </span>
                </>
              );
              const cls =
                "flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-accent";
              return profile?.repositories.some((r) => r.nameWithOwner === name) ? (
                <button type="button" className={cls} key={name} onClick={() => open(name)}>
                  {row}
                </button>
              ) : (
                <a
                  className={cls}
                  key={name}
                  href={"https://github.com/" + name}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ArrowUpRight size={14} />
                  {row}
                </a>
              );
            })}
            {entries.length > 7 && (
              <Button size="sm" variant="ghost" onClick={() => expand(!all)}>
                {all ? gt`Show less` : gt`Show all`}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
