import { NextResponse } from 'next/server'
import { getDb } from '@/db'
import { getSmsSender } from '@/lib/sms'
import { requestOtp } from '@/lib/auth-service'

export async function POST(req: Request) {
  const { phone } = await req.json().catch(() => ({ phone: '' }))
  const result = await requestOtp(getDb(), getSmsSender(), String(phone ?? ''))
  if (!result.ok) return NextResponse.json(result, { status: 400 })
  return NextResponse.json(result)
}
