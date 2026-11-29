import { useEffect, useRef, useState } from 'react'
import {
  HERO_DOTS,
  ROLLOUT_COLS,
  ROLLOUT_ROWS,
  ROLLOUT_TOTAL,
  isDotActive,
  isDotInSegment,
} from '../data/rolloutDots'

function detectReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function detectLowPowerOrNoWebGL() {
  if (typeof window === 'undefined') return true
  if (detectReducedMotion()) return true
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency <= 2
  ) {
    return true
  }
  try {
    const test = document.createElement('canvas')
    const gl =
      test.getContext('webgl2') ||
      test.getContext('webgl') ||
      test.getContext('experimental-webgl')
    if (!gl) return true
  } catch {
    return true
  }
  return false
}

function easeOutBack(t) {
  const c1 = 1.38
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

/**
 * 2D Canvas fallback renderer for reduced-motion, no-WebGL, or low-power devices.
 * Renders all 3 cohort states (On, Eligible not yet on, Not targeted) across 1,200 dots.
 */
function FallbackRolloutCanvas({ segmentId, rolloutPct, isDark }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const draw = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width < 20 || rect.height < 20) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const pxW = Math.round(rect.width * dpr)
      const pxH = Math.round(rect.height * dpr)
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW
        canvas.height = pxH
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, rect.width, rect.height)

      const padX = Math.max(18, rect.width * 0.025)
      const padY = Math.max(18, rect.height * 0.05)
      const stepX = (rect.width - padX * 2) / (ROLLOUT_COLS - 1)
      const stepY = (rect.height - padY * 2) / (ROLLOUT_ROWS - 1)
      const radius = Math.max(2.6, Math.min(7.8, Math.min(stepX, stepY) * 0.34))

      for (let i = 0; i < HERO_DOTS.length; i++) {
        const dot = HERO_DOTS[i]
        const on = isDotActive(dot, segmentId, rolloutPct)
        const eligible = isDotInSegment(dot, segmentId)
        ctx.beginPath()
        ctx.arc(padX + dot.col * stepX, padY + dot.row * stepY, radius, 0, Math.PI * 2)
        if (on) {
          ctx.fillStyle = '#30d158'
        } else if (eligible) {
          ctx.fillStyle = isDark ? 'rgba(116, 118, 126, 0.72)' : 'rgba(110, 114, 124, 0.58)'
        } else {
          ctx.fillStyle = isDark ? 'rgba(54, 55, 60, 0.45)' : 'rgba(195, 198, 206, 0.52)'
        }
        ctx.fill()
      }

      ctx.restore()
    }

    draw()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(draw) : null
    if (observer) observer.observe(canvas)
    return () => observer?.disconnect()
  }, [segmentId, rolloutPct, isDark])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none h-full w-full select-none"
    />
  )
}

/**
 * Interactive Three.js Flip-Dot Rollout Board (40x30 = 1,200 discs in an InstancedMesh).
 * Renders On (signal green), Eligible not yet on (slate grey), and Not targeted (dim graphite)
 * edge-to-edge across the container with 180-degree mechanical flips and ripple stagger.
 */
export default function RolloutBoard({
  segmentId = 'paid',
  rolloutPct = 30,
  pointerOrigin = { col: 28, row: 14 },
  isDark = true,
}) {
  const containerRef = useRef(null)
  const canvasRef = useRef(null)
  const [useFallback, setUseFallback] = useState(() => detectLowPowerOrNoWebGL())

  const latestPropsRef = useRef({ segmentId, rolloutPct, pointerOrigin, isDark })
  const wakeLoopRef = useRef(null)
  const themeSyncRef = useRef(null)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setUseFallback(detectLowPowerOrNoWebGL())
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    latestPropsRef.current = { segmentId, rolloutPct, pointerOrigin, isDark }
    wakeLoopRef.current?.()
  }, [segmentId, rolloutPct, pointerOrigin, isDark])

  useEffect(() => {
    themeSyncRef.current?.(isDark)
  }, [isDark])

  useEffect(() => {
    if (useFallback) return
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    let disposed = false
    let cleanupFns = []

    import('three')
      .then((THREE) => {
        if (disposed || !containerRef.current || !canvasRef.current) return

        const initialDark = latestPropsRef.current.isDark

        const scene = new THREE.Scene()
        const camera = new THREE.OrthographicCamera(-20, 20, 15, -15, 0.1, 100)
        camera.position.set(0, -1.3, 30)
        camera.lookAt(0, 0, 0)

        const renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.06

        const hemiLight = new THREE.HemisphereLight(0xffffff, 0x26282e, initialDark ? 1.15 : 1.28)
        const keyLight = new THREE.DirectionalLight(0xffffff, initialDark ? 1.4 : 1.25)
        keyLight.position.set(9, 13, 18)
        const fillLight = new THREE.DirectionalLight(0xdbe8ff, initialDark ? 0.5 : 0.42)
        fillLight.position.set(-10, -8, 12)
        scene.add(hemiLight, keyLight, fillLight)

        const discGeo = new THREE.CylinderGeometry(0.355, 0.355, 0.085, 22, 1, false)
        discGeo.rotateX(Math.PI / 2)

        const sideMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.55,
          metalness: 0.22,
        })
        // Base white allows per-instance color for Eligible slate vs Not targeted graphite
        const offMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.72,
          metalness: 0.06,
        })
        const onMat = new THREE.MeshStandardMaterial({
          color: 0x2fd058,
          roughness: 0.48,
          metalness: 0.04,
        })

        const materials = [sideMat, offMat, onMat]
        const mesh = new THREE.InstancedMesh(discGeo, materials, ROLLOUT_TOTAL)
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)

        const boardGroup = new THREE.Group()
        boardGroup.rotation.x = -0.14
        boardGroup.rotation.y = -0.04
        boardGroup.add(mesh)
        scene.add(boardGroup)

        const spacingX = 1.05
        const spacingY = 1.02
        const flipAxis = new THREE.Vector3(0.84, 0.54, 0).normalize()
        const dummy = new THREE.Object3D()
        const tmpColor = new THREE.Color()

        const getInstanceColorHex = (on, eligible, dark) => {
          if (on) return 0xffffff // Full brightness Signal Green when flipped to onMat
          if (eligible) return dark ? 0x676a73 : 0x6e727c
          return dark ? 0x26272c : 0xc9ccd4
        }

        const targetStates = new Uint8Array(ROLLOUT_TOTAL)
        const targetEligible = new Uint8Array(ROLLOUT_TOTAL)
        const startAngles = new Float32Array(ROLLOUT_TOTAL)
        const currentAngles = new Float32Array(ROLLOUT_TOTAL)
        const targetAngles = new Float32Array(ROLLOUT_TOTAL)
        const startTimes = new Float32Array(ROLLOUT_TOTAL)
        const delays = new Float32Array(ROLLOUT_TOTAL)

        const initProps = latestPropsRef.current
        for (let i = 0; i < ROLLOUT_TOTAL; i++) {
          const dot = HERO_DOTS[i]
          const eligible = isDotInSegment(dot, initProps.segmentId) ? 1 : 0
          const on = eligible && dot.u * 100 < initProps.rolloutPct ? 1 : 0
          targetEligible[i] = eligible
          targetStates[i] = on
          const angle = on ? Math.PI : 0
          startAngles[i] = angle
          currentAngles[i] = angle
          targetAngles[i] = angle

          dummy.position.set(
            (dot.col - (ROLLOUT_COLS - 1) / 2) * spacingX,
            ((ROLLOUT_ROWS - 1) / 2 - dot.row) * spacingY,
            0,
          )
          dummy.quaternion.setFromAxisAngle(flipAxis, angle)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)

          tmpColor.setHex(getInstanceColorHex(on, eligible, initialDark))
          mesh.setColorAt(i, tmpColor)
        }
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true

        let lastSeg = initProps.segmentId
        let lastPct = initProps.rolloutPct
        let lastDark = initialDark
        let isAnimating = false
        let isVisible = true
        let isTabHidden = typeof document !== 'undefined' ? document.hidden : false
        let rafId = null

        const updateSize = () => {
          const rect = container.getBoundingClientRect()
          const w = Math.max(1, Math.floor(rect.width))
          const h = Math.max(1, Math.floor(rect.height))
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
          renderer.setSize(w, h, false)

          const aspect = w / h
          const boardHalfW = ((ROLLOUT_COLS - 1) * spacingX) / 2
          const boardHalfH = ((ROLLOUT_ROWS - 1) * spacingY) / 2

          // Cover the full width and height cleanly without empty left/right gaps
          const fitScaleX = (boardHalfW * 0.94) / Math.max(0.5, aspect)
          const halfH = Math.min(boardHalfH * 0.96, fitScaleX)
          const halfW = halfH * aspect

          camera.left = -halfW
          camera.right = halfW
          camera.top = halfH
          camera.bottom = -halfH
          camera.updateProjectionMatrix()

          boardGroup.position.x = 0
          renderer.render(scene, camera)
        }

        const syncTargets = (now) => {
          const {
            segmentId: seg,
            rolloutPct: pct,
            pointerOrigin: origin,
            isDark: dark,
          } = latestPropsRef.current
          if (seg === lastSeg && pct === lastPct && dark === lastDark) return
          const themeChanged = dark !== lastDark
          lastSeg = seg
          lastPct = pct
          lastDark = dark

          let changed = false
          let colorChanged = themeChanged
          const pCol = origin?.col ?? 28
          const pRow = origin?.row ?? 14

          for (let i = 0; i < ROLLOUT_TOTAL; i++) {
            const dot = HERO_DOTS[i]
            const eligible = isDotInSegment(dot, seg) ? 1 : 0
            const nextOn = eligible && dot.u * 100 < pct ? 1 : 0

            if (eligible !== targetEligible[i] || nextOn !== targetStates[i] || themeChanged) {
              targetEligible[i] = eligible
              tmpColor.setHex(getInstanceColorHex(nextOn, eligible, dark))
              mesh.setColorAt(i, tmpColor)
              colorChanged = true
            }

            if (nextOn !== targetStates[i]) {
              targetStates[i] = nextOn
              startAngles[i] = currentAngles[i]
              targetAngles[i] = nextOn ? Math.PI : 0
              const dist = Math.hypot(dot.col - pCol, dot.row - pRow)
              delays[i] = Math.min(250, dist * 6.8)
              startTimes[i] = now
              changed = true
            }
          }

          if (colorChanged && mesh.instanceColor) {
            mesh.instanceColor.needsUpdate = true
          }
          if (changed) {
            isAnimating = true
          } else if (colorChanged) {
            renderer.render(scene, camera)
          }
        }

        const renderLoop = (now) => {
          rafId = null
          if (disposed || !isVisible || isTabHidden) return

          syncTargets(now)

          if (isAnimating) {
            let stillMoving = false
            const duration = 285

            for (let i = 0; i < ROLLOUT_TOTAL; i++) {
              const dot = HERO_DOTS[i]
              const targetA = targetAngles[i]
              let nextA = currentAngles[i]

              if (nextA !== targetA) {
                const elapsed = now - startTimes[i] - delays[i]
                if (elapsed <= 0) {
                  stillMoving = true
                } else if (elapsed < duration) {
                  const t = elapsed / duration
                  nextA = startAngles[i] + (targetA - startAngles[i]) * easeOutBack(t)
                  stillMoving = true
                } else {
                  nextA = targetA
                }
                currentAngles[i] = nextA
              }

              dummy.position.set(
                (dot.col - (ROLLOUT_COLS - 1) / 2) * spacingX,
                ((ROLLOUT_ROWS - 1) / 2 - dot.row) * spacingY,
                0,
              )
              dummy.quaternion.setFromAxisAngle(flipAxis, nextA)
              dummy.updateMatrix()
              mesh.setMatrixAt(i, dummy.matrix)
            }

            mesh.instanceMatrix.needsUpdate = true
            renderer.render(scene, camera)
            isAnimating = stillMoving
          }

          if (isAnimating) {
            rafId = requestAnimationFrame(renderLoop)
          }
        }

        const wakeLoop = () => {
          if (disposed || !isVisible || isTabHidden) return
          if (rafId === null) {
            rafId = requestAnimationFrame(renderLoop)
          }
        }

        wakeLoopRef.current = wakeLoop
        themeSyncRef.current = (dark) => {
          hemiLight.intensity = dark ? 1.15 : 1.28
          keyLight.intensity = dark ? 1.4 : 1.25
          fillLight.intensity = dark ? 0.5 : 0.42
          wakeLoop()
        }

        updateSize()

        const resizeObserver =
          typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null
        resizeObserver?.observe(container)

        const intersectionObserver =
          typeof IntersectionObserver !== 'undefined'
            ? new IntersectionObserver(
                (entries) => {
                  isVisible = entries[0]?.isIntersecting ?? true
                  if (isVisible) wakeLoop()
                  else if (rafId !== null) {
                    cancelAnimationFrame(rafId)
                    rafId = null
                  }
                },
                { threshold: 0.02 },
              )
            : null
        intersectionObserver?.observe(container)

        const onVisibilityChange = () => {
          isTabHidden = document.hidden
          if (!isTabHidden) wakeLoop()
          else if (rafId !== null) {
            cancelAnimationFrame(rafId)
            rafId = null
          }
        }
        document.addEventListener('visibilitychange', onVisibilityChange)

        cleanupFns = [
          () => {
            if (rafId !== null) cancelAnimationFrame(rafId)
          },
          () => resizeObserver?.disconnect(),
          () => intersectionObserver?.disconnect(),
          () => document.removeEventListener('visibilitychange', onVisibilityChange),
          () => {
            discGeo.dispose()
            sideMat.dispose()
            offMat.dispose()
            onMat.dispose()
            renderer.dispose()
          },
        ]
      })
      .catch(() => {
        if (!disposed) setUseFallback(true)
      })

    return () => {
      disposed = true
      wakeLoopRef.current = null
      themeSyncRef.current = null
      for (const fn of cleanupFns) fn()
    }
  }, [useFallback])

  if (useFallback) {
    return (
      <div ref={containerRef} className="h-full w-full">
        <FallbackRolloutCanvas
          segmentId={segmentId}
          rolloutPct={rolloutPct}
          isDark={isDark}
        />
      </div>
    )
  }

  return (
    <div ref={containerRef} className="h-full w-full">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none block h-full w-full select-none"
      />
    </div>
  )
}
