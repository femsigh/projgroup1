//Binary min-heap
export class MinHeap {
    constructor() {
        this.keys = [];
        this.vals = [];
    }
    get size() {
        return this.keys.length;
    }

    //Add an entry
    push(key,val){
        const k = this.keys, v = this.vals;
        let i = k.length;
        k.push(key);
        v.push(val);
        while(i >0) {
            const p = (i - 1)>> 1;
            if(k[p]<= key) break;
            k[i] = k[p];
            v[i]= v[p];
            i = p;
        }
        k[i] = key;
        v[i] = val;
    }

    // return the smallest key of [key.val]
    pop(){
        const k = this.keys, v = this.vals;
        const n = k.length;
        if(n === 0) return undefined; // when empty null
        const topKey = k[0], topVal = v[0];
        const lastKey = k.pop(), lastVal = v.pop();
        if(n>1) {
            const m= n - 1;
            let i = 0;
            while (true) {
                let c =2 * i + 1;
                if(c >= m) break;
                if(c +1 <m && k[c+1] <k[c]) c++;
                if(k[c] >= lastKey) break;
                k[i] = k[c];
                v[i] = v[c];
                i = c;
            }
            k[i] = lastKey;
            v[i] = lastVal;
        }
        return [topKey,topVal];
    }
}