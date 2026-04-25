import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { VRMLoaderPlugin, VRMUtils, VRM } from '@pixiv/three-vrm';

declare global {
    interface Window {
        vrmGlobal?: VRM;
        currentTtsLevel?: number;
        isUsingRealPCM?: boolean;
        currentActiveWordText?: string;
        currentWordStartTime?: number;
        currentWordDuration?: number;
        isBlinking?: boolean;
    }
}

interface VRMAvatarProps {
    status: 'idle' | 'speaking' | 'listening' | 'thinking';
}

export const VRMAvatar: React.FC<VRMAvatarProps> = ({ status }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const vrmRef = useRef<VRM | null>(null);
    const reqAnimFrameRef = useRef<number | null>(null);
    const clockRef = useRef(new THREE.Clock());
    const [isLoading, setIsLoading] = useState(true);
    const isSpeakingRef = useRef(status === 'speaking');

    useEffect(() => {
        isSpeakingRef.current = status === 'speaking';
    }, [status]);

    useEffect(() => {
        if (!containerRef.current || !canvasRef.current) return;

        const container = containerRef.current;
        const canvas = canvasRef.current;

        const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(window.devicePixelRatio);

        const camera = new THREE.PerspectiveCamera(35.0, container.clientWidth / container.clientHeight, 0.1, 20.0);
        camera.position.set(0.0, 1.15, 1.4);

        const scene = new THREE.Scene();

        const light = new THREE.DirectionalLight(0xffffff, Math.PI);
        light.position.set(1.0, 1.0, 1.0).normalize();
        scene.add(light);

        const ambientLight = new THREE.AmbientLight(0xffffff, Math.PI * 0.5);
        scene.add(ambientLight);

        const orbitControls = new OrbitControls(camera, renderer.domElement);
        orbitControls.enableDamping = true;
        orbitControls.dampingFactor = 0.05;
        orbitControls.enablePan = true;
        orbitControls.enableZoom = true;
        orbitControls.target.set(0.0, 1.15, 0.0); // look at the face/bust area
        orbitControls.update();

        const loader = new GLTFLoader();
        loader.register((parser) => {
            return new VRMLoaderPlugin(parser);
        });

        loader.load(
            '/avatar.vrm',
            (gltf) => {
                const vrm = gltf.userData.vrm as VRM;
                vrmRef.current = vrm;
                window.vrmGlobal = vrm;

                VRMUtils.removeUnnecessaryJoints(gltf.scene);

                scene.add(vrm.scene);
                vrm.scene.rotation.y = Math.PI;

                setIsLoading(false);
            },
            (progress) => console.log('Loading VRM...', 100.0 * (progress.loaded / progress.total), '%'),
            (error) => console.error('Failed to load VRM:', error)
        );

        let t = 0;
        
        const animate = () => {
            reqAnimFrameRef.current = requestAnimationFrame(animate);

            const deltaTime = clockRef.current.getDelta();
            t += deltaTime;

            const vrm = vrmRef.current;
            if (vrm) {

                if (vrm.humanoid) {
                    // Arm relaxation (removing T-pose)
                    const leftArm = vrm.humanoid.getNormalizedBoneNode('leftUpperArm') || vrm.humanoid.getRawBoneNode('leftUpperArm');
                    const rightArm = vrm.humanoid.getNormalizedBoneNode('rightUpperArm') || vrm.humanoid.getRawBoneNode('rightUpperArm');
                    if (leftArm) leftArm.rotation.z = 1.35;
                    if (rightArm) rightArm.rotation.z = -1.35;

                    const spine = vrm.humanoid.getNormalizedBoneNode('spine');
                    if (spine) {
                        spine.rotation.x = Math.sin(t * Math.PI) * 0.01;
                        spine.rotation.y = Math.sin(t * Math.PI * 0.3) * 0.01;
                    }
                    
                    const head = vrm.humanoid.getNormalizedBoneNode('head');
                    if (head) {
                        head.rotation.x = Math.sin(t * Math.PI * 0.5) * 0.02;
                        head.rotation.y = Math.cos(t * Math.PI * 0.5) * 0.03;
                    }
                }
                vrm.update(deltaTime);
            }
            
            orbitControls.update(); // Update controls for damping

            renderer.render(scene, camera);
        };

        animate();

        const handleResize = () => {
            if (!container) return;
            camera.aspect = container.clientWidth / container.clientHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(container.clientWidth, container.clientHeight);
        };
        window.addEventListener('resize', handleResize);

        return () => {
            if (reqAnimFrameRef.current) cancelAnimationFrame(reqAnimFrameRef.current);
            window.removeEventListener('resize', handleResize);
            orbitControls.dispose();
            renderer.dispose();
        };
    }, []);

    useEffect(() => {
        const updateMouth = () => {
            const vrm = vrmRef.current;
            if (vrm && vrm?.expressionManager) {
                if (isSpeakingRef.current) {
                    const level = typeof window.currentTtsLevel === 'number' ? window.currentTtsLevel : 0;
                    
                    // Boosted sensitivity so the avatar picks up even quiet/bass-heavy PCM amplitudes 
                    let mouthOpen = Math.min(Math.max(level * 3.0, 0), 1.0); 

                    // Fallback to basic random flap if using browser TTS which provides no PCM data or if analyser is missing
                    if ((mouthOpen === 0 || !window.isUsingRealPCM) && isSpeakingRef.current) {
                        mouthOpen = Math.random() * 0.4 + 0.1;
                    }
                    
                    // Smooth visual mouth opening to prevent robotic flashing open and closed
                    // Reset visemes
                    ['aa', 'ee', 'ih', 'oh', 'ou'].forEach(v => vrm?.expressionManager?.setValue(v, 0));
                    
                    if (mouthOpen > 0.02) {
                        const wordText = (window.currentActiveWordText || '').toLowerCase().replace(/[^a-z]/g, '');
                        const startTime = window.currentWordStartTime || Date.now();
                        const duration = window.currentWordDuration || 300;
                        const elapsed = Date.now() - startTime;
                        
                        // Extract vowels from the current word to catch phonemes
                        const vowels = wordText.match(/[aeiou]/g);
                        
                        if (vowels && vowels.length > 0) {
                            // Find which vowel phoneme we are currently on based on time proportion
                            const progress = Math.min(Math.max(elapsed / duration, 0), 1);
                            const vowelIndex = Math.min(Math.floor(progress * vowels.length), vowels.length - 1);
                            const targetVowel = vowels[vowelIndex];
                            
                            // Map english vowel letter to VRM viseme shape
                            let viseme = 'aa';
                            if (targetVowel === 'a') viseme = 'aa';
                            else if (targetVowel === 'e') viseme = 'ee';
                            else if (targetVowel === 'i') viseme = 'ih';
                            else if (targetVowel === 'o') viseme = 'oh';
                            else if (targetVowel === 'u') viseme = 'ou';
                            
                            // Emphasize the actual primary vowel using the audio amplitude (boosted for more expression)
                            vrm?.expressionManager?.setValue(viseme, mouthOpen);
                            
                            // Add slight fallback jaw drop ('aa') if it's not 'aa' so her mouth actually opens
                            if (viseme !== 'aa') {
                                vrm?.expressionManager?.setValue('aa', mouthOpen * 0.6);
                            }
                        } else {
                            // Fallback if no vowels found for current phoneme (e.g. "shhh", "hmm")
                            vrm?.expressionManager?.setValue('aa', mouthOpen);
                            vrm?.expressionManager?.setValue('ih', mouthOpen * 0.5);
                        }
                    }
                } else {
                    ['aa', 'ee', 'ih', 'oh', 'ou'].forEach(v => vrm?.expressionManager?.setValue(v, 0));
                }

                // Global natural blinking (independent of speaking to emulate human behavior)
                if (Math.random() > 0.98 && !window.isBlinking) {
                    window.isBlinking = true;
                    if (vrm?.expressionManager) vrm?.expressionManager?.setValue('blink', 1);
                    setTimeout(() => {
                        if (vrm?.expressionManager) vrm?.expressionManager?.setValue('blink', 0);
                        setTimeout(() => {
                           window.isBlinking = false;
                        }, 50); // slight cooldown
                    }, 150); // eye closed duration
                }
            }
        };

        const interval = setInterval(updateMouth, 30);
        return () => clearInterval(interval);
    }, []);

    return (
        <div id="avatar-container" ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden', borderRadius: '16px', background: 'radial-gradient(circle at 50% 50%, rgba(139, 92, 246, 0.1), rgba(10, 10, 10, 0.5))', border: '1px solid rgba(139, 92, 246, 0.2)', boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)' }}>
            <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: '100%', outline: 'none' }} />
            {isLoading && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b5cf6', fontWeight: 600, fontSize: '0.9rem', letterSpacing: '0.1em', animation: 'pulse 1.5s infinite' }}>
                    LOADING EXAMINER...
                </div>
            )}
            
            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'linear-gradient(to bottom, rgba(255,255,255,0.05) 0%, transparent 50%, rgba(0,0,0,0.4) 100%)' }} />
            
            <div style={{ position: 'absolute', top: '16px', right: '16px', display: 'flex', alignItems: 'center', gap: '8px', zIndex: 10 }}>
                <div style={{ 
                    width: '8px', height: '8px', borderRadius: '50%', 
                    background: status === 'speaking' ? '#10b981' : status === 'listening' ? '#ef4444' : status === 'thinking' ? '#3b82f6' : '#f59e0b', 
                    boxShadow: `0 0 10px ${status === 'speaking' ? '#10b981' : status === 'listening' ? '#ef4444' : status === 'thinking' ? '#3b82f6' : '#f59e0b'}`, 
                    animation: status !== 'idle' ? 'pulse 1s infinite' : 'none' 
                }} />
                <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.05em' }}>
                    {status.toUpperCase()}
                </span>
            </div>
        </div>
    );
};
