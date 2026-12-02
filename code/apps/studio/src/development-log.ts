import { mount } from 'svelte'
import DevelopmentLogWindow from './system/runtime/log/DevelopmentLogWindow.svelte'

mount(DevelopmentLogWindow, { target: document.getElementById('development-log')! })
