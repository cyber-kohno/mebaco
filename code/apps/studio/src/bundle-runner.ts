import { mount } from 'svelte'
import './app.css'
import BundleRunner from './system/client/BundleRunner.svelte'

mount(BundleRunner, { target: document.getElementById('app')! })
