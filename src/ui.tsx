import React, { createContext, useContext } from 'react'
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextProps,
  type ViewStyle,
  type StyleProp,
} from 'react-native'
import { ChevronDown, Search } from 'lucide-react-native'
import type { Place, Settings } from './types'

export const light = {
  dark: false,
  paper: '#FFFEFB',
  ink: '#091C37',
  muted: '#506480',
  line: '#DEE5EA',
  accent: '#075ADB',
  tint: '#D8F2FF',
  soft: '#F0F5F8',
  sky: '#82E6ED',
  red: '#AD3541',
  inverse: '#FFFFFF',
}
export const night = {
  dark: true,
  paper: '#10192D',
  ink: '#EFF6FF',
  muted: '#AABDD5',
  line: '#2A3C54',
  accent: '#93C9FF',
  tint: '#1A3C61',
  soft: '#192842',
  sky: '#031B38',
  red: '#FFADB2',
  inverse: '#10213B',
}
export const Theme = createContext(light)
export const useTheme = () => useContext(Theme)
export const row: ViewStyle = { flexDirection: 'row', alignItems: 'center' }
export const spread: ViewStyle = { ...row, justifyContent: 'space-between' }
export const center: ViewStyle = { alignItems: 'center', justifyContent: 'center' }

const textStyles = StyleSheet.create({
  display: { fontSize: 32, fontFamily: 'Heavy', letterSpacing: -0.9 },
  title: { fontSize: 21, fontFamily: 'Heavy', letterSpacing: -0.55 },
  main: { fontSize: 17, fontFamily: 'Bold', letterSpacing: -0.25 },
  body: { fontSize: 16, fontFamily: 'Medium' },
  small: { fontSize: 14, fontFamily: 'Medium' },
  label: { fontSize: 14, fontFamily: 'Bold' },
  tiny: { fontSize: 12, fontFamily: 'Medium' },
})
export function T({
  kind = 'body',
  color,
  style,
  ...props
}: TextProps & {
  kind?: keyof typeof textStyles
  color?: string
}) {
  const theme = useTheme()
  return (
    <Text
      {...props}
      style={[{ includeFontPadding: false, color: color ?? theme.ink }, textStyles[kind], style]}
    />
  )
}

export function Tap({
  children,
  onPress,
  label,
  style,
  selected,
  disabled,
  expanded,
}: {
  children: React.ReactNode
  onPress: () => void
  label: string
  style?: StyleProp<ViewStyle>
  selected?: boolean
  disabled?: boolean
  expanded?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ selected, disabled, expanded }}
      style={({ pressed }) => [
        { minHeight: 48, minWidth: 48, opacity: disabled ? 0.5 : pressed ? 0.62 : 1 },
        style,
      ]}
    >
      {children}
    </Pressable>
  )
}

export function Rule() {
  return <View style={{ height: 1, backgroundColor: useTheme().line }} />
}

export function Action({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme()
  return (
    <Tap
      label={label}
      onPress={onPress}
      style={[
        center,
        { alignSelf: 'center', backgroundColor: theme.accent, paddingHorizontal: 24, borderRadius: 28 },
      ]}
    >
      <T kind="main" color={theme.inverse}>
        {label}
      </T>
    </Tap>
  )
}

export function Logo({ size = 44 }: { size?: number }) {
  const { dark } = useTheme()
  return (
    <View
      style={[
        center,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: dark ? '#B5E9FA' : 'transparent',
        },
      ]}
    >
      <Image
        source={require('../assets/logo.png')}
        style={{ width: dark ? size * 0.85 : size, height: dark ? size * 0.85 : size }}
        fadeDuration={0}
      />
    </View>
  )
}

const states =
  'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming'.split(
    '|',
  )
const codes =
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(
    ' ',
  )

export function placeText(place: Place) {
  if (!place.region || place.country === 'ZZ' || place.region === 'GPS location') return place.name
  const suffix = codes[states.indexOf(place.region)] || place.region
  return place.name + ', ' + suffix
}

export type PlaceActions = { place: Place; switchPlace: () => void; search: () => void }
export function PlaceBar({ place, switchPlace, search, title }: PlaceActions & { title?: string }) {
  const c = useTheme()
  return (
    <View style={[spread, { paddingHorizontal: 12, minHeight: 54 }]}>
      {title && (
        <T kind="title" style={{ marginLeft: 8, marginRight: 12, fontSize: 24 }}>
          {title}
        </T>
      )}
      <Tap
        label={'Switch location, ' + placeText(place)}
        onPress={switchPlace}
        style={[row, { flex: 1, justifyContent: title ? 'flex-end' : 'flex-start', gap: 6 }]}
      >
        {!title && <Logo />}
        <T kind={title ? 'body' : 'title'} numberOfLines={1} style={{ flexShrink: 1 }}>
          {placeText(place)}
        </T>
        <ChevronDown size={20} color={c.ink} strokeWidth={2.8} />
      </Tap>
      <Tap label="Search locations" style={[center, { marginLeft: 4 }]} onPress={search}>
        <Search size={23} strokeWidth={2.3} color={c.ink} />
      </Tap>
    </View>
  )
}

export function temp(value: number, unit: Settings['unit']) {
  return Math.round(unit === 'C' ? (value - 32) / 1.8 : value) + '°'
}
export function clock(time: string, timeZone: string, minutes = false) {
  return new Date(time)
    .toLocaleTimeString('en-US', {
      timeZone,
      hour: 'numeric',
      minute: minutes ? '2-digit' : undefined,
      hour12: true,
    })
    .replace(/[\u202f\u00a0]/g, ' ')
}
export function prettyDay(date: string, full = false) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: full ? 'long' : 'short',
    month: full ? 'short' : undefined,
    day: full ? 'numeric' : undefined,
  })
}
