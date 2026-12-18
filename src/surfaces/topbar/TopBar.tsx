"use client";
import { Ellipsis, FileOutput, Plus, Type } from "lucide-react";
import { DropdownMenu, Toolbar } from "radix-ui";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { getCommand } from "@/registry";
import { COLOR_LABELS, type ColorName } from "@/editor/palette";
import { useCompose } from "../core/context";
import { keepKeyboardFocus, runFromSurface } from "../core/run";
import { useToolbarState, type ToolbarState } from "../core/state";
import { useStore } from "../core/store";
import { Button, MenuContent, SubMenu, Tip } from "../core/ui";
import {
  ALIGN_IDS,
  BlockTypeItems,
  ColorItems,
  CommandItems,
  DocumentItems,
  FontSizeItems,
  INDENT_IDS,
  InsertItems,
  ListItems,
  MORE_TEXT_IDS,
  SpacingItems,
  iconOf,
} from "../menus";
import { fitGroups } from "./fit";

type RenderProps = { state: ToolbarState; measure: boolean };

type Group = {
  id: string;
  /** Accessible group name and its label inside "More". */
  label: string;
  /** Lower moves into "More" first (DESIGN.md order). The bar never wraps: anything that does
   *  not fit on one row goes into "More", B I U S last. */
  overflow?: number;
  render: (p: RenderProps) => ReactNode;
  /** Menu items used when the group lives in "More". */
  items: (p: { state: ToolbarState; container?: HTMLElement | null }) => ReactNode;
};

/** A command button wired into the toolbar's roving focus. */
function CmdButton({
  id,
  state,
  measure,
  showLabel = true,
}: {
  id: string;
  state: ToolbarState;
  measure: boolean;
  showLabel?: boolean;
}) {
  const ctx = useCompose();
  const c = getCommand(id);
  const iconOnly = c.iconOnly;
  const btn = (
    <Button
      icon={c.icon}
      label={c.label}
      showLabel={showLabel && !iconOnly}
      shortcut={c.shortcut}
      active={state.active[id]}
      aria-pressed={c.isActive && !c.input ? !!state.active[id] : undefined}
      disabled={state.enabled[id] === false || !state.editable}
      onClick={(e) => {
        const ev = { detail: e.detail, currentTarget: e.currentTarget };
        const anchor = e.currentTarget;
        keepKeyboardFocus(ev, () => runFromSurface(ctx, c, { anchor }));
      }}
    />
  );
  if (measure) return btn;
  return (
    <Tip label={c.label} shortcut={c.shortcut}>
      <Toolbar.Button asChild>{btn}</Toolbar.Button>
    </Tip>
  );
}

/** A dropdown trigger with a text label, wired into the toolbar. */
function MenuButton({
  label,
  tip,
  icon,
  measure,
  children,
  active,
  disabled,
  menuLabel,
  shortcut,
  labelClassName,
  ariaLabel,
}: {
  ariaLabel?: string;
  label: string;
  tip?: string;
  icon?: ReturnType<typeof iconOf>;
  measure: boolean;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
  menuLabel?: string;
  shortcut?: string;
  labelClassName?: string;
}) {
  const trigger = (
    <Button
      icon={icon}
      label={label}
      chevron
      active={active}
      disabled={disabled}
      className={labelClassName}
      aria-label={ariaLabel}
    >
      {label}
    </Button>
  );
  if (measure) return trigger;
  return (
    <DropdownMenu.Root modal={false}>
      <Tip label={tip ?? label} shortcut={shortcut}>
        <DropdownMenu.Trigger asChild>
          <Toolbar.Button asChild>{trigger}</Toolbar.Button>
        </DropdownMenu.Trigger>
      </Tip>
      <MenuContent label={menuLabel ?? tip ?? label}>{children}</MenuContent>
    </DropdownMenu.Root>
  );
}

const colorLabel = (base: string, c: string | null) =>
  c ? `${base}: ${COLOR_LABELS[c as ColorName]}` : base;

export const TOP_BAR_GROUPS: Group[] = [
  {
    id: "history",
    label: "History",
    overflow: 10,
    render: (p) => (
      <>
        <CmdButton id="undo" {...p} />
        <CmdButton id="redo" {...p} />
      </>
    ),
    items: (p) => <CommandItems ids={["undo", "redo"]} state={p.state} />,
  },
  {
    id: "blockType",
    label: "Block type",
    overflow: 13,
    render: ({ state, measure }) => {
      const c = getCommand(state.blockType);
      return (
        <MenuButton
          label={c.label}
          ariaLabel={`Block type: ${c.label}`}
          tip="Block type"
          icon={c.icon}
          measure={measure}
          disabled={!state.editable}
        >
          <BlockTypeItems state={state} />
        </MenuButton>
      );
    },
    items: (p) => <BlockTypeItems state={p.state} />,
  },
  {
    id: "fontSize",
    label: "Font size",
    overflow: 7,
    render: ({ state, measure }) => (
      <MenuButton
        label={String(state.fontSize ?? 16)}
        tip={state.fontSize ? `Font size: ${state.fontSize} px` : "Font size: default"}
        menuLabel="Font size"
        icon={iconOf("fontSize")}
        measure={measure}
        active={!!state.fontSize}
        disabled={!state.editable}
      >
        <FontSizeItems state={state} />
      </MenuButton>
    ),
    items: (p) => <FontSizeItems state={p.state} />,
  },
  {
    id: "marks",
    label: "Text style",
    overflow: 14,
    render: (p) => (
      <>
        {["bold", "italic", "underline", "strike"].map((id) => (
          <CmdButton key={id} id={id} {...p} />
        ))}
      </>
    ),
    items: (p) => <CommandItems ids={["bold", "italic", "underline", "strike"]} state={p.state} />,
  },
  {
    id: "textColor",
    label: "Text colour",
    overflow: 6,
    render: ({ state, measure }) => (
      <MenuButton
        label="Colour"
        tip={colorLabel("Text colour", state.textColor)}
        menuLabel="Text colour"
        icon={iconOf("textColor")}
        measure={measure}
        active={!!state.textColor}
        disabled={!state.editable}
      >
        <ColorItems state={state} kind="textColor" />
      </MenuButton>
    ),
    items: (p) => <ColorItems state={p.state} kind="textColor" />,
  },
  {
    id: "highlight",
    label: "Highlight",
    overflow: 5,
    render: ({ state, measure }) => (
      <MenuButton
        label="Highlight"
        tip={colorLabel("Highlight", state.highlight)}
        menuLabel="Highlight"
        icon={iconOf("highlight")}
        measure={measure}
        active={!!state.highlight}
        disabled={!state.editable}
        shortcut={getCommand("highlight").shortcut}
      >
        <ColorItems state={state} kind="highlight" />
      </MenuButton>
    ),
    items: (p) => <ColorItems state={p.state} kind="highlight" />,
  },
  {
    id: "link",
    label: "Link",
    overflow: 11,
    render: (p) => <CmdButton id="link" {...p} />,
    items: (p) => <CommandItems ids={["link"]} state={p.state} />,
  },
  {
    id: "moreText",
    label: "More text styles",
    overflow: 4,
    render: ({ state, measure }) => (
      <MenuButton
        label="Styles"
        tip="More text styles"
        icon={Type}
        measure={measure}
        active={MORE_TEXT_IDS.some((id) => state.active[id])}
        disabled={!state.editable}
      >
        <CommandItems ids={MORE_TEXT_IDS} state={state} />
      </MenuButton>
    ),
    items: (p) => <CommandItems ids={MORE_TEXT_IDS} state={p.state} />,
  },
  {
    id: "align",
    label: "Align",
    overflow: 8,
    render: ({ state, measure }) => {
      const current = ALIGN_IDS.find((id) => state.active[id]) ?? "alignLeft";
      return (
        <MenuButton
          label="Align"
          tip={getCommand(current).label}
          menuLabel="Align"
          icon={iconOf(current)}
          measure={measure}
          disabled={!state.editable}
        >
          <CommandItems ids={ALIGN_IDS} state={state} />
        </MenuButton>
      );
    },
    items: (p) => <CommandItems ids={ALIGN_IDS} state={p.state} />,
  },
  {
    id: "lists",
    label: "Lists",
    overflow: 9,
    render: ({ state, measure }) => {
      const current = ["bulletList", "numberedList", "checklist", "toggleList"].find(
        (id) => state.active[id],
      );
      return (
        <MenuButton
          label="Lists"
          icon={iconOf(current ?? "bulletList")}
          measure={measure}
          active={!!current}
          disabled={!state.editable}
        >
          <ListItems state={state} />
        </MenuButton>
      );
    },
    items: (p) => <ListItems state={p.state} container={p.container} />,
  },
  {
    id: "spacing",
    label: "Line spacing",
    overflow: 2,
    render: ({ state, measure }) => (
      <MenuButton
        label="Spacing"
        tip="Line spacing"
        icon={iconOf("lineSpacing")}
        measure={measure}
        active={!!state.lineSpacing}
        disabled={!state.editable}
      >
        <SpacingItems state={state} />
      </MenuButton>
    ),
    items: (p) => <SpacingItems state={p.state} />,
  },
  {
    id: "indent",
    label: "Indent",
    overflow: 3,
    render: ({ state, measure }) => (
      <MenuButton
        label="Indent"
        icon={iconOf("indent")}
        measure={measure}
        disabled={!state.editable}
      >
        <CommandItems ids={INDENT_IDS} state={state} />
      </MenuButton>
    ),
    items: (p) => <CommandItems ids={INDENT_IDS} state={p.state} />,
  },
  {
    id: "insert",
    label: "Insert",
    overflow: 12,
    render: ({ state, measure }) => (
      <MenuButton label="Insert" icon={Plus} measure={measure} disabled={!state.editable}>
        <InsertItems state={state} />
      </MenuButton>
    ),
    items: (p) => <InsertItems state={p.state} />,
  },
  {
    id: "document",
    label: "Document",
    overflow: 1,
    render: ({ state, measure }) => (
      <MenuButton label="Document" icon={FileOutput} measure={measure}>
        <DocumentItems state={state} />
      </MenuButton>
    ),
    items: (p) => <DocumentItems state={p.state} />,
  },
];

const GROUP_GAP = 2;
const SEP = 7;

export function TopBar({ end }: { end?: ReactNode }) {
  const { editor, ui } = useCompose();
  const state = useToolbarState(editor, ["topbar"]);
  const barRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [entering, setEntering] = useState<Set<string>>(new Set());
  const [moreHost, setMoreHost] = useState<HTMLElement | null>(null);
  const widths = useRef<Record<string, number>>({});

  // Measure every group once (and when fonts load); refit when the container resizes.
  useLayoutEffect(() => {
    const bar = barRef.current;
    const m = measureRef.current;
    if (!bar || !m) return;
    const measure = () => {
      m.querySelectorAll<HTMLElement>("[data-group]").forEach((el) => {
        widths.current[el.dataset.group!] = el.getBoundingClientRect().width + SEP + GROUP_GAP;
      });
    };
    const fit = () => {
      const style = getComputedStyle(bar);
      const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const endW = endRef.current?.getBoundingClientRect().width ?? 0;
      const available = bar.clientWidth - pad - endW - 2;
      const moreW =
        (m.querySelector<HTMLElement>("[data-more]")?.getBoundingClientRect().width ?? 80) + SEP;
      const next = fitGroups(
        TOP_BAR_GROUPS.map((g) => ({
          id: g.id,
          width: widths.current[g.id] ?? 0,
          overflow: g.overflow,
        })),
        available,
        moreW,
      );
      setHidden((prev) => {
        const same = prev.size === next.size && [...next].every((id) => prev.has(id));
        if (same) return prev;
        setEntering(new Set([...prev].filter((id) => !next.has(id))));
        return next;
      });
    };
    measure();
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(bar);
    document.fonts?.ready.then(() => {
      measure();
      fit();
    });
    return () => ro.disconnect();
  }, []);

  const aiActive = useStore(ui, (s) => s.aiActive);
  const visible = TOP_BAR_GROUPS.filter((g) => !hidden.has(g.id));
  const overflowed = TOP_BAR_GROUPS.filter((g) => hidden.has(g.id));

  return (
    <div className="cx-topbar" ref={barRef}>
      <Toolbar.Root
        className="cx-topbar-groups"
        aria-label="Formatting"
        loop
        // The AI takeover owns the document; formatting is unavailable until it closes.
        inert={aiActive}
        data-disabled={aiActive || undefined}
      >
        {visible.map((g, i) => (
          <Fragment key={g.id}>
            {i > 0 && <Toolbar.Separator className="cx-sep" />}
            <div
              className="cx-group"
              role="group"
              aria-label={g.label}
              data-entering={entering.has(g.id) ? "" : undefined}
              onAnimationEnd={() => setEntering(new Set())}
            >
              {g.render({ state, measure: false })}
            </div>
          </Fragment>
        ))}
        {overflowed.length > 0 && (
          <>
            <Toolbar.Separator className="cx-sep" />
            <DropdownMenu.Root modal={false}>
              <Tip label="More tools">
                <DropdownMenu.Trigger asChild>
                  <Toolbar.Button asChild>
                    <Button icon={Ellipsis} label="More" chevron className="cx-more-trigger">
                      More
                    </Button>
                  </Toolbar.Button>
                </DropdownMenu.Trigger>
              </Tip>
              <MenuContent label="More tools" ref={setMoreHost}>
                {overflowed.map((g) => (
                  <SubMenu key={g.id} label={g.label} container={moreHost}>
                    {g.items({ state, container: moreHost })}
                  </SubMenu>
                ))}
              </MenuContent>
            </DropdownMenu.Root>
          </>
        )}
      </Toolbar.Root>
      <div className="cx-topbar-end" ref={endRef}>
        {end}
      </div>

      {/* Off-screen copy used only to measure group widths. */}
      <div className="cx-measure" aria-hidden inert>
        <div className="cx-measure-row" ref={measureRef}>
          {TOP_BAR_GROUPS.map((g) => (
            <div key={g.id} className="cx-group" data-group={g.id}>
              {g.render({ state, measure: true })}
            </div>
          ))}
          <div data-more="">
            <Button icon={Ellipsis} label="More" chevron>
              More
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
