import { useState, useRef, useEffect } from 'react'
import './App.css'
import { getISO226SPL } from './iso226'

type Channel = 'left' | 'right' | 'both'

function App() {
  const [isPlaying, setIsPlaying] = useState<number | null>(null)
  const [isSweeping, setIsSweeping] = useState(false)
  const [isSweepPaused, setIsSweepPaused] = useState(false)
  const [currentSweepFreq, setCurrentSweepFreq] = useState<number | null>(null)
  const [sweepElapsedTime, setSweepElapsedTime] = useState(0)
  const [volumeLevel, setVolumeLevel] = useState<number>(0)
  const [channel, setChannel] = useState<Channel>('both')
  const [useLoudness, setUseLoudness] = useState(false)
  const audioContextRef = useRef<AudioContext | null>(null)
  const oscillatorRef = useRef<OscillatorNode | null>(null)
  const gainNodeRef = useRef<GainNode | null>(null)
  const pannerRef = useRef<StereoPannerNode | null>(null)
  const sweepIntervalRef = useRef<number | null>(null)
  const sweepStartTimeRef = useRef<number>(0)

  const frequencies = [125, 250, 500, 1000, 2000, 4000, 6000, 8000, 10000, 12000, 14000]
  const volumeLevels = [0, -6, -12, -18, -24, -30, -36, -42, -48, -54, -60] // dB

  // dBからゲイン値への変換（ラウドネス補正を含む）
  const dbToGain = (db: number, freq?: number): number => {
    let adjustedDb = db
    if (useLoudness && freq) {
      const loudnessCorrection = getISO226SPL(freq, 0)
      adjustedDb = db - loudnessCorrection
    }
    return Math.pow(10, adjustedDb / 20)
  }

  // チャンネルからパン値への変換
  const channelToPan = (ch: Channel): number => {
    switch (ch) {
      case 'left': return -1
      case 'right': return 1
      case 'both': return 0
    }
  }

  const playTone = (frequency: number) => {
    // 既に再生中の音を停止
    stopTone()

    // AudioContextを作成（まだ作成されていない場合）
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext()
    }

    const audioContext = audioContextRef.current

    // オシレーター（サイン波生成器）を作成
    const oscillator = audioContext.createOscillator()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency

    // ゲインノード（音量調整）を作成
    const gainNode = audioContext.createGain()
    gainNode.gain.value = dbToGain(volumeLevel, frequency)

    // ステレオパンナーノード（左右振り分け）を作成
    const panner = audioContext.createStereoPanner()
    panner.pan.value = channelToPan(channel)

    // 接続: オシレーター -> ゲイン -> パンナー -> 出力
    oscillator.connect(gainNode)
    gainNode.connect(panner)
    panner.connect(audioContext.destination)

    // 再生開始
    oscillator.start()

    oscillatorRef.current = oscillator
    gainNodeRef.current = gainNode
    pannerRef.current = panner
    setIsPlaying(frequency)
  }

  const stopTone = () => {
    if (oscillatorRef.current) {
      oscillatorRef.current.stop()
      oscillatorRef.current.disconnect()
      oscillatorRef.current = null
    }
    if (gainNodeRef.current) {
      gainNodeRef.current.disconnect()
      gainNodeRef.current = null
    }
    if (pannerRef.current) {
      pannerRef.current.disconnect()
      pannerRef.current = null
    }
    setIsPlaying(null)
  }

  const changeVolume = (db: number) => {
    setVolumeLevel(db)
    // 再生中の場合は音量を即座に変更
    if (gainNodeRef.current && isPlaying) {
      gainNodeRef.current.gain.value = dbToGain(db, isPlaying)
    }
  }

  const changeChannel = (ch: Channel) => {
    setChannel(ch)
    // 再生中の場合はチャンネルを即座に変更
    if (pannerRef.current) {
      pannerRef.current.pan.value = channelToPan(ch)
    }
  }

  const startSweep = () => {
    // 通常の再生を停止
    stopTone()
    
    // 既存のスイープをクリーンアップ（再開の場合は除く）
    if (!isSweepPaused) {
      stopSweep()
      setSweepElapsedTime(0)
    }

    // AudioContextを作成
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext()
    }

    const audioContext = audioContextRef.current

    // 開始周波数と残り時間を計算
    const startFreq = isSweepPaused && currentSweepFreq ? currentSweepFreq : 100
    const remainingTime = 20 - sweepElapsedTime
    const endFreq = 16000

    // オシレーターを作成
    const oscillator = audioContext.createOscillator()
    oscillator.type = 'sine'
    oscillator.frequency.value = startFreq

    // ゲインノードを作成
    const gainNode = audioContext.createGain()
    gainNode.gain.value = dbToGain(volumeLevel)

    // ステレオパンナーを作成
    const panner = audioContext.createStereoPanner()
    panner.pan.value = channelToPan(channel)

    // 接続
    oscillator.connect(gainNode)
    gainNode.connect(panner)
    panner.connect(audioContext.destination)

    // スイープ設定
    const startTime = audioContext.currentTime
    oscillator.frequency.setValueAtTime(startFreq, startTime)
    oscillator.frequency.exponentialRampToValueAtTime(endFreq, startTime + remainingTime)

    oscillator.start()
    oscillator.stop(startTime + remainingTime)

    oscillatorRef.current = oscillator
    gainNodeRef.current = gainNode
    pannerRef.current = panner
    setIsSweeping(true)
    setIsSweepPaused(false)
    setCurrentSweepFreq(startFreq)

    // 周波数表示を更新するタイマー
    sweepStartTimeRef.current = Date.now()
    sweepIntervalRef.current = window.setInterval(() => {
      const elapsed = sweepElapsedTime + (Date.now() - sweepStartTimeRef.current) / 1000
      if (elapsed >= 20) {
        stopSweep()
      } else {
        // 指数関数的に周波数を計算
        const ratio = elapsed / 20
        const freq = 100 * Math.pow(16000 / 100, ratio)
        setCurrentSweepFreq(Math.round(freq))
        setSweepElapsedTime(elapsed)
      }
    }, 50)

    // 残り時間後に自動停止
    setTimeout(() => {
      if (isSweeping && !isSweepPaused) {
        stopSweep()
      }
    }, remainingTime * 1000)
  }

  const pauseSweep = () => {
    // タイマーを停止
    if (sweepIntervalRef.current) {
      clearInterval(sweepIntervalRef.current)
      sweepIntervalRef.current = null
    }
    
    // オシレーターを停止
    if (oscillatorRef.current) {
      try {
        oscillatorRef.current.stop()
      } catch {
        // エラーを無視
      }
      oscillatorRef.current.disconnect()
      oscillatorRef.current = null
    }
    if (gainNodeRef.current) {
      gainNodeRef.current.disconnect()
      gainNodeRef.current = null
    }
    if (pannerRef.current) {
      pannerRef.current.disconnect()
      pannerRef.current = null
    }
    
    setIsSweepPaused(true)
  }

  const resumeSweep = () => {
    startSweep()
  }

  const stopSweep = () => {
    if (sweepIntervalRef.current) {
      clearInterval(sweepIntervalRef.current)
      sweepIntervalRef.current = null
    }
    if (oscillatorRef.current) {
      try {
        oscillatorRef.current.stop()
      } catch {
        // 既に停止している場合のエラーを無視
      }
      oscillatorRef.current.disconnect()
      oscillatorRef.current = null
    }
    if (gainNodeRef.current) {
      gainNodeRef.current.disconnect()
      gainNodeRef.current = null
    }
    if (pannerRef.current) {
      pannerRef.current.disconnect()
      pannerRef.current = null
    }
    setIsSweeping(false)
    setIsSweepPaused(false)
    setCurrentSweepFreq(null)
    setSweepElapsedTime(0)
  }

  // クリーンアップ
  useEffect(() => {
    return () => {
      stopSweep()
      stopTone()
    }
  }, [])

  const toggleLoudness = () => {
    const newUseLoudness = !useLoudness
    setUseLoudness(newUseLoudness)
    // 再生中の場合は音量を即座に更新
    if (gainNodeRef.current && isPlaying) {
      gainNodeRef.current.gain.value = dbToGain(volumeLevel, isPlaying)
    }
  }

  return (
    <div className="app">
      <h1>サイン波トーンジェネレーター</h1>
      <p>ボタンをクリックして各周波数のサイン波を再生します</p>
      
      <div className="frequency-control">
        <h2>周波数選択</h2>
        <div className="button-grid">
          {frequencies.map((freq) => (
            <button
              key={freq}
              onClick={() => isPlaying === freq ? stopTone() : playTone(freq)}
              className={isPlaying === freq ? 'active' : ''}
              disabled={isSweeping || isSweepPaused}
            >
              {freq} Hz
            </button>
          ))}
        </div>
      </div>

      <div className="sweep-control">
        <h2>スイープ再生</h2>
        <div className="sweep-buttons">
          <button
            onClick={isSweeping ? (isSweepPaused ? resumeSweep : pauseSweep) : startSweep}
            className={isSweeping && !isSweepPaused ? 'active sweep-button' : 'sweep-button'}
          >
            {isSweeping && !isSweepPaused ? '一時停止' : isSweepPaused ? '再開' : '100Hz → 16000Hz (20秒)'}
          </button>
          {(isSweeping || isSweepPaused) && (
            <button onClick={stopSweep} className="stop-button">
              停止
            </button>
          )}
        </div>
        {(isSweeping || isSweepPaused) && currentSweepFreq && (
          <div className="sweep-status">
            {isSweepPaused ? '一時停止中: ' : '現在の周波数: '}{currentSweepFreq} Hz ({sweepElapsedTime.toFixed(1)}秒経過)
          </div>
        )}
      </div>

      <div className="channel-control">
        <h2>チャンネル選択</h2>
        <div className="button-grid">
          <button
            onClick={() => changeChannel('left')}
            className={channel === 'left' ? 'active' : ''}
          >
            左 (L)
          </button>
          <button
            onClick={() => changeChannel('both')}
            className={channel === 'both' ? 'active' : ''}
          >
            両方 (L+R)
          </button>
          <button
            onClick={() => changeChannel('right')}
            className={channel === 'right' ? 'active' : ''}
          >
            右 (R)
          </button>
        </div>
      </div>

      <div className="volume-control">
        <h2>音量調整</h2>
        <div className="button-grid">
          {volumeLevels.map((level) => (
            <button
              key={level}
              onClick={() => changeVolume(level)}
              className={volumeLevel === level ? 'active' : ''}
            >
              {level} dB
            </button>
          ))}
        </div>
        <div className="volume-status">
          現在の音量: {volumeLevel} dB
          {useLoudness && isPlaying && (
            <span> (補正: {getISO226SPL(isPlaying, 0).toFixed(1)} dB)</span>
          )}
        </div>
        <div className="loudness-control">
          <button
            onClick={toggleLoudness}
            className={useLoudness ? 'active' : ''}
            role="checkbox"
            aria-checked={useLoudness}
          >
            ラウドネス適用 (ISO 226:2003)
          </button>
        </div>
      </div>

      {isPlaying && !isSweeping && (
        <div className="status">
          再生中: {isPlaying} Hz
        </div>
      )}

      {isPlaying && !isSweeping && (
        <button onClick={stopTone} className="stop-button">
          停止
        </button>
      )}
    </div>
  )
}

export default App
