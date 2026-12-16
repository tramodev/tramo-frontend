// Copyright (C) 2026 Ezequiel Martino
// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next"
import Link from "next/link"
import { Calendar, User, CreditCard, Shield, Bell, Palette } from "lucide-react"
import { SettingsView } from "@/components/profile/settings-view"
import { PlanPanel } from "@/components/profile/plan-panel"
import { PrivacySettings } from "@/components/profile/privacy-settings"
import { NotificationSettings } from "@/components/profile/notification-settings"
import { NoteThemeSettings } from "@/components/profile/note-theme-settings"
import { getNotificationPreferences } from "@/lib/notification-prefs"
import { getNoteThemePreference } from "@/lib/note-theme-prefs"
import { getMyProfile } from "@/lib/profile"
import { getSubscriptionStatus } from "@/lib/subscription"
import { getUsername } from "@/lib/auth"
import { getPrivacySettings } from "@/lib/privacy"
import { getBlockedUsersPage } from "@/lib/blocked-users"
import { PAGE_SIZE } from "@/lib/config"

export const metadata: Metadata = {
  title: "Settings",
  robots: { index: false, follow: false },
}

type Tab = "account" | "editor" | "plan" | "notifications" | "privacy"

const TAB_KEYS: Tab[] = ["account", "editor", "plan", "notifications", "privacy"]
const TABS: { key: Tab; label: string; icon: typeof User }[] = [
  { key: "account", label: "Account", icon: User },
  { key: "editor", label: "Editor", icon: Palette },
  { key: "plan", label: "Plan", icon: CreditCard },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "privacy", label: "Privacy", icon: Shield },
]

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; patreon?: string }>
}) {
  const { tab: tabParam, patreon } = await searchParams
  const tab: Tab = TAB_KEYS.includes(tabParam as Tab) ? (tabParam as Tab) : "account"

  const [fetchedProfile, cookieUsername] = await Promise.all([getMyProfile(), getUsername()])
  const profile = fetchedProfile ?? { username: cookieUsername ?? "", email: "", bio: null, birthDate: null, location: null, website: null, imageUrl: null, createdAt: null }

  const [privacy, blockedUsers] = tab === "privacy"
    ? await Promise.all([getPrivacySettings(), getBlockedUsersPage(0, PAGE_SIZE)])
    : [null, null]

  const notificationPrefs = tab === "notifications" ? await getNotificationPreferences() : null
  const noteTheme = tab === "editor" ? await getNoteThemePreference() : null

  return (
    <main id="main-content" tabIndex={-1} className="container-app flex-1">
      <div className="pt-9 px-6 md:px-12 pb-16">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[13.5rem_minmax(0,1fr)] md:gap-14 xl:grid-cols-[13.5rem_minmax(0,1fr)_13.5rem] items-start">
          <nav aria-label="Settings" className="flex flex-col gap-1 md:sticky md:top-6">
            <h1 className="font-display text-[2.25rem] font-normal leading-[1.1] mb-8">Settings</h1>
            {TABS.map(({ key, label, icon: Icon }) => (
              <Link
                key={key}
                href={`/settings?tab=${key}`}
                className={`flex items-center gap-3 h-10 rounded-full px-4 text-sm font-medium transition-colors ${tab === key
                  ? "bg-secondary text-secondary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
              >
                <Icon className="size-[18px]" />
                {label}
              </Link>
            ))}
          </nav>

          <div className="min-w-0 w-full max-w-[35rem] xl:mx-auto flex flex-col gap-11">
            {tab === "account" && (
              <>
                <section>
                  <h2 className="mb-1 text-lg font-medium">Account information</h2>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Your username and email are used to sign in and can&apos;t be changed here.
                  </p>
                  <dl className="flex flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm border-t border-border">
                      <dt className="text-muted-foreground">Username</dt>
                      <dd className="min-w-0 break-all font-medium">{profile.username}</dd>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm border-t border-border">
                      <dt className="text-muted-foreground">Email</dt>
                      <dd className="min-w-0 break-all font-medium">{profile.email || "—"}</dd>
                    </div>
                    {profile.createdAt && (
                      <div className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm border-t border-b border-border">
                        <dt className="text-muted-foreground">Joined</dt>
                        <dd className="inline-flex items-center gap-1.5 font-medium">
                          <Calendar className="h-[14px] w-[14px]" />
                          {new Date(profile.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                        </dd>
                      </div>
                    )}
                  </dl>
                </section>
                <SettingsView />
              </>
            )}
            {tab === "editor" && <NoteThemeSettings initialTheme={noteTheme} />}
            {tab === "plan" && <PlanPanel initialStatus={await getSubscriptionStatus()} patreonStatus={patreon} />}
            {tab === "notifications" && notificationPrefs && (
              <NotificationSettings
                initialEnabled={notificationPrefs.notificationsEnabled}
                initialMutedTypes={notificationPrefs.mutedNotificationTypes}
              />
            )}
            {tab === "privacy" && privacy && blockedUsers && (
              <PrivacySettings
                initialVisibility={privacy.profileVisibility}
                initialShowUpvotes={privacy.showUpvotes}
                initialAllowForks={privacy.allowForks}
                initialCommentsPolicy={privacy.commentsPolicy}
                initialBlockedUsers={blockedUsers.items}
                initialBlockedUsersHasMore={blockedUsers.hasMore}
                pageSize={PAGE_SIZE}
              />
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
