"use client";

import { useState } from "react";
import {
  Activity,
  BookOpen,
  Bell,
  Bold,
  Check,
  CircleHelp,
  FileQuestion,
  Info,
  LayoutDashboard,
  List,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppIcon, IconButton, NavigationIcon, StatusIcon } from "@/components/icons/icon-system";
import styles from "@/components/icons/icon-system.module.css";

const sizes = ["xs", "sm", "md", "lg", "xl"] as const;
const strokes = [
  { label: "Default", value: "default" },
  { label: "Compact", value: "compact" },
  { label: "Emphasis", value: "emphasis" },
] as const;

export default function IconShowcase() {
  const [dark, setDark] = useState(false);

  return (
    <main className={`${styles.showcase} ${dark ? "dark" : ""}`}>
      <div className={styles.showcaseInner}>
        <header className={styles.showcaseHeader}>
          <div>
            <h1>Icon system</h1>
            <p>Lucide icons, shared sizes, strokes and semantic states.</p>
          </div>
          <div className={styles.themeControls} aria-label="Theme preview">
            <Button variant={!dark ? "secondary" : "ghost"} size="sm" onClick={() => setDark(false)}>Light</Button>
            <Button variant={dark ? "secondary" : "ghost"} size="sm" onClick={() => setDark(true)}>Dark</Button>
          </div>
        </header>

        <section className={styles.showcaseSection}>
          <h2>Sizes</h2>
          <div className={styles.sampleRow}>
            {sizes.map((size) => <div className={styles.sizeSample} key={size}>
              <AppIcon icon={Activity} size={size} />
              <span>{size.toUpperCase()} · {size === "xs" ? 14 : size === "sm" ? 16 : size === "md" ? 18 : size === "lg" ? 20 : 24}px</span>
            </div>)}
          </div>
        </section>

        <section className={styles.showcaseSection}>
          <h2>Stroke weights</h2>
          <div className={styles.sampleRow}>
            {strokes.map(({ label, value }) => <div className={styles.strokeSample} key={value}>
              <AppIcon icon={FileQuestion} size="lg" strokeWidth={value} />
              <span>{label} · {value === "emphasis" ? "2" : "1.75"}</span>
            </div>)}
          </div>
        </section>

        <section className={styles.showcaseSection}>
          <h2>States</h2>
          <div className={styles.sampleRow}>
            <div className={styles.stateSample}><AppIcon icon={CircleHelp} />Default</div>
            <button type="button" className={styles.hoverSample} title="Hover state" aria-label="Hover state"><AppIcon icon={Search} />Hover</button>
            <div className={styles.stateSample}><AppIcon icon={Check} active />Active</div>
            <div className={styles.stateSample}><AppIcon icon={Bell} disabled />Disabled</div>
          </div>
        </section>

        <section className={styles.showcaseSection}>
          <h2>Navigation</h2>
          <div className={styles.sampleRow}>
            <div className={styles.navSample}><NavigationIcon icon={LayoutDashboard} /><span>Overview</span></div>
            <div className={`${styles.navSample} ${styles.navSampleActive}`} aria-current="page"><NavigationIcon icon={BookOpen} active /><span>Question bank</span></div>
            <div className={styles.navSample}><NavigationIcon icon={FileQuestion} /><span>Exam forms</span></div>
          </div>
        </section>

        <section className={styles.showcaseSection}>
          <h2>Toolbar</h2>
          <div className={styles.toolbar} role="toolbar" aria-label="Example editor toolbar">
            <IconButton icon={Bold} label="Bold" tooltip="Bold" />
            <IconButton icon={List} label="Bulleted list" tooltip="Bulleted list" />
            <IconButton icon={SlidersHorizontal} label="Formatting options" tooltip="Formatting options" variant="outline" />
          </div>
        </section>

        <section className={styles.showcaseSection}>
          <h2>Icon buttons</h2>
          <div className={styles.buttonVariants}>
            <IconButton icon={Settings2} label="Settings" variant="default" />
            <IconButton icon={Search} label="Search" variant="ghost" />
            <IconButton icon={Info} label="Information" variant="outline" />
            <IconButton icon={Trash2} label="Delete" variant="destructive" />
            <IconButton icon={Bell} label="Notifications disabled" disabled />
          </div>
        </section>

        <section className={styles.showcaseSection}>
          <h2>Status</h2>
          <div className={styles.sampleRow}>
            <div className={styles.statusSample}><StatusIcon status="success" />Success</div>
            <div className={styles.statusSample}><StatusIcon status="warning" />Warning</div>
            <div className={styles.statusSample}><StatusIcon status="error" />Error</div>
            <div className={styles.statusSample}><StatusIcon status="information" />Information</div>
          </div>
        </section>

        <p className={styles.themeNote}>Theme preview uses the application’s existing shadcn color tokens.</p>
      </div>
    </main>
  );
}
