import { useGT } from "gt-react";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { type ReactElement, type ReactNode, useState } from "react";
import { Menu, MenuTrigger, MenuPopup, MenuSearchInput, MenuItem } from "./ui/menu";
import { Button } from "./ui/button";
import { Check, ChevronDown } from "lucide-react";

export function Picker({
  label,
  choices: options,
  value,
  select,
  trigger,
  icon,
  align = "start",
  searchable = false,
}: {
  label: string;
  choices: [string, string][];
  value: string;
  select: (id: string) => void;
  trigger?: ReactElement;
  icon?: ReactNode;
  align?: "start" | "end";
  searchable?: boolean;
}) {
  const gt = useGT();
  const [query, setQuery] = useState("");
  const searchEnabled = searchable || options.length > 8;
  const needle = query.trim().toLowerCase();
  const matches = options.filter(
    ([path, name]) => name.toLowerCase().includes(needle) || path.toLowerCase().includes(needle),
  );
  return (
    <MenuPrimitive.FilterProvider filter={null}>
      <Menu
        onOpenChange={(open) => {
          if (!open) setQuery("");
        }}
      >
        <MenuTrigger
          render={trigger ?? <Button size="sm" variant="outline" className="max-w-full" />}
          aria-label={label}
        >
          {icon}
          <span className="truncate">{options.find(([path]) => path === value)?.[1] ?? label}</span>
          <ChevronDown size={13} />
        </MenuTrigger>
        <MenuPopup align={align} className={searchEnabled ? "w-60" : "min-w-24 max-w-60"}>
          {searchEnabled && (
            <MenuSearchInput
              autoFocus
              render={<MenuPrimitive.Input />}
              aria-label={gt`Search`}
              placeholder={gt`Search`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          <MenuPrimitive.List className="max-h-56 overflow-y-auto [scrollbar-width:none]">
            {matches.map(([path, name]) => (
              <MenuItem
                key={path}
                title={path.startsWith("/") ? path : name}
                onClick={() => select(path)}
              >
                <span className="flex-1 truncate">{name}</span>
                {path === value && <Check className="size-3.5" />}
              </MenuItem>
            ))}
            {!matches.length && (
              <div className="p-2 text-sm text-muted-foreground">{gt`No matches`}</div>
            )}
          </MenuPrimitive.List>
        </MenuPopup>
      </Menu>
    </MenuPrimitive.FilterProvider>
  );
}
