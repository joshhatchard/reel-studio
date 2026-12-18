import { CogIcon } from "lucide-react"

import { ComingSoon, PageContainer, PageHeader, PreviewLabel, Section } from "@/components/page"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { ALL_ITEMS } from "@/lib/nav"

const section = ALL_ITEMS.find((i) => i.url === "/settings")!

export function SettingsPage() {
  return (
    <PageContainer>
      <PageHeader title="Settings" description={section.description} />
      <ComingSoon
        icon={CogIcon}
        title="Configuration"
        line="Manage API keys, connect workers and check that every service is healthy."
      />
      <Section>
        <PreviewLabel>Layout preview, controls disabled</PreviewLabel>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Keys</CardTitle>
              <CardDescription>Stored on the server, never shown in full.</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="key-voice">Voice provider key</FieldLabel>
                  <Input id="key-voice" disabled placeholder="Not set" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="key-model">Model provider key</FieldLabel>
                  <Input id="key-model" disabled placeholder="Not set" />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Workers</CardTitle>
              <CardDescription>Machines that run voice and render jobs.</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor="worker-mac">Mac render worker</FieldLabel>
                    <FieldDescription>Status unknown.</FieldDescription>
                  </FieldContent>
                  <Switch id="worker-mac" disabled />
                </Field>
                <FieldSeparator />
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor="worker-mini">Mini server worker</FieldLabel>
                    <FieldDescription>Status unknown.</FieldDescription>
                  </FieldContent>
                  <Switch id="worker-mini" disabled />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Health</CardTitle>
              <CardDescription>Checks for every service Reel Engine depends on.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
                  <Skeleton className="size-2.5 rounded-full" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </Section>
    </PageContainer>
  )
}
