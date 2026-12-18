import { describe, it, expect } from 'vitest'
import { projectName } from '@/lib/meta'

describe('test harness', () => {
  it('resolves the @ alias and runs', () => {
    expect(projectName).toBe('RelStatus')
  })
})
