import { Switch, Text, TextInput, View } from 'react-native';
import { type AfmDraft, type AfmRowDraft, emptyRow } from '../lib/afmForm';
import { AFM_FORM_HELP } from '../lib/copy';
import { colors, common } from './theme';
import { Button, Chip, Field, RadioGroup } from './ui';

function Input({ label, value, onChange, placeholder, numeric = true }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; numeric?: boolean }) {
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      keyboardType={numeric ? 'numbers-and-punctuation' : 'default'}
      style={common.input}
      value={value}
      onChangeText={onChange}
    />
  );
}

function RowEditor({ row, index, onChange, onRemove }: { row: AfmRowDraft; index: number; onChange: (r: AfmRowDraft) => void; onRemove: (() => void) | null }) {
  const n = `Row ${index + 1}`;
  const set = <K extends keyof AfmRowDraft>(k: K, v: AfmRowDraft[K]) => onChange({ ...row, [k]: v });
  return (
    <View style={common.card} testID={`afm-row-${index}`}>
      <Text style={common.h2}>{n}</Text>
      <Field label="In any period of ...">
        <Input label={`${n} period`} value={row.period} onChange={(v) => set('period', v)} placeholder={row.periodUnit === 'days' ? 'e.g. 14' : 'e.g. 24 or 5:15'} />
        <RadioGroup label={`${n} period unit`}>
          <Chip label="hours" selected={row.periodUnit === 'hours'} onPress={() => set('periodUnit', 'hours')} testID={`afm-row-${index}-hours`} />
          <Chip label="days" selected={row.periodUnit === 'days'} onPress={() => set('periodUnit', 'days')} testID={`afm-row-${index}-days`} />
        </RadioGroup>
      </Field>
      <Field label="... a driver must not work for more than (hours)">
        <Input label={`${n} maximum work`} value={row.maxWork} onChange={(v) => set('maxWork', v)} placeholder="e.g. 15:30" />
      </Field>
      <Field label="... a driver must not rest for less than (hours)">
        <Input label={`${n} minimum rest`} value={row.minRest} onChange={(v) => set('minRest', v)} placeholder="e.g. 8:30" />
      </Field>
      <Field label="... which includes continuous stationary rest (number of periods × hours)">
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <View style={{ width: 72 }}>
            <Input label={`${n} number of continuous rest periods`} value={row.continuousCount} onChange={(v) => set('continuousCount', v)} />
          </View>
          <Text style={common.text}>×</Text>
          <View style={{ flex: 1 }}>
            <Input label={`${n} continuous stationary rest`} value={row.continuousHours} onChange={(v) => set('continuousHours', v)} placeholder="e.g. 7 or 24" />
          </View>
        </View>
      </Field>
      <Field label="Night rest breaks it must include (number)">
        <Input label={`${n} night rest breaks`} value={row.nightRestBreaks} onChange={(v) => set('nightRestBreaks', v)} placeholder="leave blank if none" />
      </Field>
      <Field label="Relevant major rest break for this period (hours, from the certificate's conditions)">
        <Input label={`${n} relevant major rest break`} value={row.majorRestHours} onChange={(v) => set('majorRestHours', v)} placeholder="24 h periods or longer only, e.g. 7" />
      </Field>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[common.text, { flex: 1 }]}>Has a normal operating limit (footnote)</Text>
        <Switch accessibilityLabel={`${n} normal operating limit`} value={row.normalLimit} onValueChange={(v) => set('normalLimit', v)} />
      </View>
      {row.normalLimit ? (
        <>
          <Field label="Normal operating limit of (hours)">
            <Input label={`${n} normal limit hours`} value={row.normalHours} onChange={(v) => set('normalHours', v)} placeholder="e.g. 14" />
          </Field>
          <Field label="can be exceeded no more than (times)">
            <Input label={`${n} normal limit times`} value={row.normalTimes} onChange={(v) => set('normalTimes', v)} placeholder="e.g. 3" />
          </Field>
          <Field label="in any period of (days)">
            <Input label={`${n} normal limit days`} value={row.normalDays} onChange={(v) => set('normalDays', v)} placeholder="e.g. 7" />
          </Field>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[common.text, { flex: 1 }]}>Must not be on consecutive days</Text>
            <Switch accessibilityLabel={`${n} not on consecutive days`} value={row.normalNotConsecutive} onValueChange={(v) => set('normalNotConsecutive', v)} />
          </View>
        </>
      ) : null}
      {onRemove ? <Button title={`Remove row ${index + 1}`} tone="ghost" small onPress={onRemove} /> : null}
    </View>
  );
}

/** Form for the operator's AFM hours, laid out like Table 1 of the AFM Certificate of Accreditation. */
export function AfmHoursEditor({ draft, onChange, errors }: { draft: AfmDraft; onChange: (d: AfmDraft) => void; errors?: readonly string[] }) {
  const setRow = (i: number, r: AfmRowDraft) => onChange({ ...draft, rows: draft.rows.map((x, j) => (j === i ? r : x)) });
  return (
    <View style={{ gap: 12 }} testID="afm-editor">
      <Text style={common.h2} accessibilityRole="header">Your AFM hours</Text>
      <Text style={common.muted}>{AFM_FORM_HELP}</Text>
      <Field label="Accreditation number (optional)">
        <Input label="AFM accreditation number" value={draft.accreditationNumber} onChange={(v) => onChange({ ...draft, accreditationNumber: v })} numeric={false} placeholder="e.g. NHVAS12345" />
      </Field>
      <Field label="Expires (DD/MM/YYYY, optional)">
        <Input label="AFM accreditation expiry" value={draft.expires} onChange={(v) => onChange({ ...draft, expires: v })} placeholder="DD/MM/YYYY" />
      </Field>
      {draft.rows.map((r, i) => (
        <RowEditor key={i} row={r} index={i} onChange={(x) => setRow(i, x)} onRemove={draft.rows.length > 1 ? () => onChange({ ...draft, rows: draft.rows.filter((_, j) => j !== i) }) : null} />
      ))}
      <Button title="Add a row" tone="ghost" onPress={() => onChange({ ...draft, rows: [...draft.rows, emptyRow()] })} testID="afm-add-row" />
      {errors && errors.length > 0 ? (
        <View testID="afm-errors">
          {errors.map((e) => (
            <Text key={e} style={common.error}>
              {e}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
