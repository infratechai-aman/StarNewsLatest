'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import {
  Check, Copy, ExternalLink, Globe, RefreshCw, ShieldCheck, Sparkles, TestTube,
} from 'lucide-react'
import {
  ADSENSE_FORMAT_OPTIONS,
  ADSENSE_SLOT_DEFINITIONS,
  buildAdsTxtContent,
  getDefaultAdSenseSettings,
  normalizeAdSenseClientId,
  normalizeAdSenseSlotId,
  sanitizeAdSenseSettings,
} from '@/lib/adsense'
import {
  fetchAdSenseSettings,
  getAdSenseSettings,
  saveAdSenseSettingsRemote,
} from '@/lib/contentStore'

export default function AdminAdSensePanel({ toast }) {
  const [settings, setSettings] = useState(() => getDefaultAdSenseSettings())
  const [rawClientInput, setRawClientInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const local = getAdSenseSettings()
    setSettings(local)
    setRawClientInput(local.clientId || '')
    fetchAdSenseSettings()
      .then((remote) => {
        setSettings(remote)
        setRawClientInput(remote.clientId || '')
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const normalizedClient = normalizeAdSenseClientId(rawClientInput)
  const effectiveSettings = sanitizeAdSenseSettings({
    ...settings,
    clientId: normalizedClient || rawClientInput,
  })
  const adsTxtPreview = buildAdsTxtContent(effectiveSettings)

  const handleSave = async (nextState = null) => {
    setSaving(true)
    try {
      const candidate = nextState || {
        ...settings,
        clientId: normalizedClient || rawClientInput.trim(),
      }
      if (rawClientInput.trim() && !normalizeAdSenseClientId(rawClientInput)) {
        toast?.({
          title: 'Invalid Publisher ID',
          description: 'Use ca-pub-XXXXXXXXXXXXXXXX (16 digits) or leave blank.',
          variant: 'destructive',
        })
        setSaving(false)
        return
      }
      const clean = sanitizeAdSenseSettings(candidate)
      const res = await saveAdSenseSettingsRemote(clean)
      setSettings(clean)
      setRawClientInput(clean.clientId || '')
      if (res?.remoteOk) {
        toast?.({ title: 'Google AdSense Settings Saved', description: 'Synced live with Firestore & /ads.txt' })
      } else {
        toast?.({ title: 'Saved locally, server sync failed — please re-login', variant: 'destructive' })
      }
    } finally {
      setSaving(false)
    }
  }

  const updateSlot = (slotKey, patch) => {
    setSettings((prev) => ({
      ...prev,
      slots: {
        ...prev.slots,
        [slotKey]: {
          ...(prev.slots?.[slotKey] || {}),
          ...patch,
        },
      },
    }))
  }

  const copyAdsTxt = async () => {
    try {
      await navigator.clipboard.writeText(adsTxtPreview)
      toast?.({ title: 'ads.txt copied to clipboard' })
    } catch {
      toast?.({ title: 'Copy failed', variant: 'destructive' })
    }
  }

  return (
    <Card className="border-0 shadow-sm rounded-2xl overflow-hidden bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 ring-1 ring-emerald-200/70">
      <CardHeader className="bg-white/85 backdrop-blur-sm border-b border-emerald-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg font-bold text-gray-800 flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700">
                <Globe className="h-4 w-4" />
              </div>
              Google AdSense Integration
              <Badge
                variant="outline"
                className={
                  settings.enabled && normalizedClient
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : normalizedClient
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-gray-100 text-gray-600 border-gray-200'
                }
              >
                {settings.enabled && normalizedClient
                  ? 'Live'
                  : normalizedClient
                  ? 'Verified / Ready (Paused)'
                  : 'Needs Publisher ID'}
              </Badge>
            </CardTitle>
            <CardDescription className="mt-1">
              Manage your Publisher ID, Auto Ads, live /ads.txt, verification tag, In-Article & Multiplex slots.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => {
              setLoading(true)
              fetchAdSenseSettings({ force: true })
                .then((r) => {
                  setSettings(r)
                  setRawClientInput(r.clientId || '')
                  toast?.({ title: 'Refreshed AdSense settings' })
                })
                .finally(() => setLoading(false))
            }}
            className="rounded-xl border-emerald-200 text-emerald-700 hover:bg-emerald-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-6 space-y-6 bg-white/80">
        {/* Master Controls */}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex items-center justify-between p-4 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <div>
              <p className="font-bold text-gray-800">Enable Google AdSense</p>
              <p className="text-xs text-gray-500">Loads adsbygoogle.js & activates enabled ad slots</p>
            </div>
            <Switch
              checked={Boolean(settings.enabled)}
              onCheckedChange={(checked) => {
                const updated = { ...settings, enabled: checked }
                setSettings(updated)
                handleSave({ ...updated, clientId: normalizedClient || rawClientInput.trim() })
              }}
              className="data-[state=checked]:bg-emerald-600"
            />
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-blue-50/60 border border-blue-100">
            <div>
              <p className="font-bold text-gray-800 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-blue-600" /> Auto Ads Script
              </p>
              <p className="text-xs text-gray-500">Allow Google Auto Ads when AdSense is active</p>
            </div>
            <Switch
              checked={settings.autoAdsEnabled !== false}
              onCheckedChange={(checked) => setSettings((s) => ({ ...s, autoAdsEnabled: checked }))}
              className="data-[state=checked]:bg-blue-600"
            />
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-purple-50/60 border border-purple-100">
            <div>
              <p className="font-bold text-gray-800 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-purple-600" /> Verification Meta Tag
              </p>
              <p className="text-xs text-gray-500">Outputs &lt;meta name=&quot;google-adsense-account&quot;&gt; in &lt;head&gt;</p>
            </div>
            <Switch
              checked={settings.verifyMetaEnabled !== false}
              onCheckedChange={(checked) => setSettings((s) => ({ ...s, verifyMetaEnabled: checked }))}
              className="data-[state=checked]:bg-purple-600"
            />
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-amber-50/60 border border-amber-100">
            <div>
              <p className="font-bold text-gray-800 flex items-center gap-1.5">
                <TestTube className="h-4 w-4 text-amber-600" /> Safe Test Mode
              </p>
              <p className="text-xs text-gray-500">Sets data-adtest=&quot;on&quot; while previewing slots</p>
            </div>
            <Switch
              checked={Boolean(settings.testMode)}
              onCheckedChange={(checked) => setSettings((s) => ({ ...s, testMode: checked }))}
              className="data-[state=checked]:bg-amber-600"
            />
          </div>
        </div>

        {/* Publisher ID & ads.txt */}
        <div className="grid gap-6 md:grid-cols-2 p-5 rounded-2xl bg-gray-50/80 border border-gray-200/80">
          <div className="space-y-2">
            <Label className="text-gray-700 font-semibold">Google AdSense Publisher ID</Label>
            <Input
              placeholder="ca-pub-1234567890123456"
              value={rawClientInput}
              onChange={(e) => setRawClientInput(e.target.value)}
              className="bg-white rounded-xl font-mono text-sm"
            />
            {rawClientInput.trim() ? (
              normalizedClient ? (
                <p className="text-xs font-medium text-emerald-700">Valid ID: {normalizedClient}</p>
              ) : (
                <p className="text-xs font-medium text-red-600">
                  Expected ca-pub- followed by 16 digits (or 16 digits alone)
                </p>
              )
            ) : (
              <p className="text-xs text-gray-500">
                Paste from AdSense → Account → Settings → Publisher ID (works for /ads.txt even before enabling live ads).
              </p>
            )}

            <div className="pt-2 space-y-1.5">
              <Label className="text-xs font-semibold text-gray-600">
                Extra /ads.txt lines (Optional reseller entries)
              </Label>
              <Textarea
                rows={2}
                placeholder="Optional extra ads.txt lines..."
                value={settings.adsTxtCustom || ''}
                onChange={(e) => setSettings((s) => ({ ...s, adsTxtCustom: e.target.value }))}
                className="bg-white rounded-xl font-mono text-xs resize-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-gray-700 font-semibold">Live /ads.txt Preview</Label>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={copyAdsTxt} className="h-7 px-2.5 text-xs rounded-lg bg-white">
                  <Copy className="h-3 w-3 mr-1" /> Copy
                </Button>
                <a
                  href="/ads.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline px-2 py-1"
                >
                  Open /ads.txt <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
            <pre className="p-3 rounded-xl bg-gray-900 text-emerald-300 font-mono text-xs overflow-x-auto min-h-[116px] whitespace-pre-wrap break-all">
              {adsTxtPreview}
            </pre>
            <p className="text-[11px] text-gray-500">
              Served dynamically at <code>/ads.txt</code> — no manual file upload required.
            </p>
          </div>
        </div>

        {/* All Ad Unit Slots */}
        <div className="space-y-3">
          <div>
            <h4 className="font-bold text-gray-800 text-sm uppercase tracking-wider">Ad Unit Slot Placements</h4>
            <p className="text-xs text-gray-500">
              Turn ON a slot and enter its numeric Slot ID from AdSense → Ads → By ad unit. Shared placements fall back to your custom banner ads when their AdSense slot is OFF.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {ADSENSE_SLOT_DEFINITIONS.map((def) => {
              const slot = settings.slots?.[def.key] || {}
              const cleanSlotId = normalizeAdSenseSlotId(slot.slotId || '')
              const isFluid = slot.format === 'fluid'
              return (
                <div
                  key={def.key}
                  className={`p-4 rounded-2xl border transition-all ${
                    slot.enabled
                      ? 'bg-emerald-50/40 border-emerald-200 shadow-xs'
                      : 'bg-gray-50/60 border-gray-200/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-gray-800 leading-snug">{def.title}</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">{def.placement}</p>
                      <span className="inline-block mt-1 text-[10px] font-semibold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                        {def.recommended}
                      </span>
                    </div>
                    <Switch
                      checked={Boolean(slot.enabled)}
                      onCheckedChange={(checked) => updateSlot(def.key, { enabled: checked })}
                      className="data-[state=checked]:bg-emerald-600 shrink-0"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px] font-semibold text-gray-600">Slot ID</Label>
                      <Input
                        placeholder="e.g. 1234567890"
                        value={slot.slotId || ''}
                        onChange={(e) => updateSlot(def.key, { slotId: e.target.value })}
                        className="bg-white rounded-lg h-9 font-mono text-xs mt-1"
                      />
                      {slot.enabled && !cleanSlotId && (
                        <span className="text-[10px] text-amber-700 font-medium">Enter 6+ digit Slot ID</span>
                      )}
                    </div>

                    <div>
                      <Label className="text-[11px] font-semibold text-gray-600">Ad Format</Label>
                      <select
                        value={slot.format || def.defaultFormat}
                        onChange={(e) => {
                          const fmt = e.target.value
                          updateSlot(def.key, {
                            format: fmt,
                            layout: fmt === 'fluid' ? (slot.layout || def.defaultLayout || 'in-article') : '',
                          })
                        }}
                        className="w-full h-9 rounded-lg border border-gray-200 bg-white px-2 text-xs font-medium text-gray-800 mt-1"
                      >
                        {ADSENSE_FORMAT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {isFluid && (
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <div>
                        <Label className="text-[11px] font-semibold text-gray-600">Fluid Layout</Label>
                        <select
                          value={slot.layout || 'in-article'}
                          onChange={(e) => updateSlot(def.key, { layout: e.target.value })}
                          className="w-full h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs text-gray-800 mt-1"
                        >
                          <option value="in-article">in-article</option>
                          <option value="in-feed">in-feed</option>
                        </select>
                      </div>
                      {slot.layout === 'in-feed' && (
                        <div>
                          <Label className="text-[11px] font-semibold text-gray-600">Layout Key</Label>
                          <Input
                            placeholder="-fb+5w+4e-db+86"
                            value={slot.layoutKey || ''}
                            onChange={(e) => updateSlot(def.key, { layoutKey: e.target.value })}
                            className="bg-white rounded-lg h-8 font-mono text-xs mt-1"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <Button
          type="button"
          disabled={saving}
          onClick={() => handleSave()}
          className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm w-full h-11 text-base"
        >
          <Check className="h-4 w-4 mr-2" />
          {saving ? 'Saving Google AdSense Settings...' : 'Save Google AdSense Settings'}
        </Button>
      </CardContent>
    </Card>
  )
}
