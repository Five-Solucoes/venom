<script setup lang="ts">
import { somar } from "../util";
const props = defineProps<{ preco: number }>();
function dobrar(v: number) { return somar(v, v); }
</script>
<template><div class="cartao">{{ dobrar(props.preco) }}</div></template>
